/**
 * The three traditions read together, the sections on love and health, and readings for several people: what the engine
 * finds, what the model is told, and what is accepted of its answer. Everyone in here is invented.
 */
import { describe, expect, test } from 'vitest';
import {
  ZiweiEngine, ageAt, bodyClaim, calledIn, checkGroup, checkReading, checkReport, fixReport, groupEvidence, groupFacts, groupMessages, groupRefused, mendGroup, mendReport, namesPut, outOfScope, readingMessages,
  reportMessages, withoutMember, yearFacts, type BirthInput, type GroupPerson, type NewYearReport, type ReportAsk,
} from '../src/index.js';
import { SAMPLE_BIRTH, SAMPLE_PRESET, SAMPLE_READING, SAMPLE_REPORT, sampleFacts } from '../../../apps/web/src/components/newyear/sample.js';
import { SAMPLE_COUPLE_CONTEXT, SAMPLE_COUPLE_REPORT, SAMPLE_GROUP, SAMPLE_GROUP_CONTEXT, SAMPLE_GROUP_REPORT, sampleCoupleFacts, sampleGroupFacts } from '../../../apps/web/src/components/newyear/group-sample.js';

const engine = new ZiweiEngine(SAMPLE_PRESET);
const LIN = sampleFacts();
const TOLD = { en: 'My manager asked me to lead a team. I have a partner and colleagues.', zh: '主管请我带团队，有同事，也有伴侣。' };
const ALL = (lang: 'en' | 'zh'): ReportAsk => ({ lang, focus: 'career', combined: true, love: 'together', health: true, context: TOLD[lang] });
/** one more sentence after a text, as its language writes it */
const plus = (t: string, sentence: string): string => `${t}${/[a-z]/i.test(sentence.slice(-2)) ? ' ' : ''}${sentence}`;
const CHILD: BirthInput = { year: 2014, month: 5, day: 20, hour: 8, minute: 30, gender: 'female', city: '上海' };

describe('dates and times', () => {
  test('a ten-year period that changes within the year is two facts, each with its own days', () => {
    const f = yearFacts(engine, { ...SAMPLE_BIRTH, year: 1995 }, 2027, 'exact');
    const ten = f.facts.filter((x) => x.id.startsWith('zw.decade'));
    expect(ten).toHaveLength(2);
    expect(ten[0]!.to! < ten[1]!.from!).toBe(true);
    expect(ten[0]!.months).not.toContain(12);
  });

  test('thirteen BaZi months touch the year: January opens in the one before', () => {
    const jan = LIN.facts.filter((x) => x.id.startsWith('bz.month.') && x.months!.includes(1)).map((x) => x.id);
    expect(jan).toEqual(['bz.month.0', 'bz.month.1']);
  });

  test.each([30, 120])('an approximate time keeps only what every chart within %s minutes says, and says what it left out', (spread) => {
    const near = yearFacts(engine, SAMPLE_BIRTH, 2027, 'approximate', spread);
    for (const minutes of [-spread, spread / 2, spread]) {
      const d = new Date(Date.UTC(1994, 8, 16, 4, 30 + minutes));
      const other = new Set(yearFacts(engine, { ...SAMPLE_BIRTH, hour: d.getUTCHours(), minute: d.getUTCMinutes() }, 2027, 'exact').facts.map((x) => x.said.en));
      for (const x of near.facts) if (!/^as\.(?:pass|sky)|^bz\.decade/.test(x.id)) expect(other.has(x.said.en), `${minutes} ${x.id}`).toBe(true);
    }
    expect(near.facts.some((x) => x.id.startsWith('as.sky'))).toBe(false);
    expect(near.facts.length).toBeLessThan(LIN.facts.length);
    if (spread === 120) expect(near.omitted.length).toBeGreaterThan(0);
  }, 20_000);

  test('with the hour unknown nothing that needs it is there, in the sections on love and health either', () => {
    const f = yearFacts(engine, SAMPLE_BIRTH, 2027, 'unknown');
    expect(f.facts.map((x) => x.id)).not.toEqual(expect.arrayContaining(['zw.rest']));
    expect(f.facts.some((x) => x.system === 'ziwei' || ['as.seventh', 'as.sixth', 'as.after'].includes(x.id))).toBe(false);
    expect(f.facts.some((x) => x.id === 'bz.partner')).toBe(true);
  });
});

describe('the three side by side', () => {
  test('what they say of a part of life is compared by the engine, with the facts it rests on', () => {
    const ids = new Set(LIN.facts.map((f) => f.id));
    for (const t of LIN.threads!) {
      for (const v of t.voices) for (const r of v.refs) expect(ids.has(r)).toBe(true);
      expect(t.relation === 'single').toBe(t.voices.length === 1);
    }
    expect(new Set(LIN.threads!.map((t) => t.relation))).toEqual(new Set(['agree', 'differ', 'single']));
    expect(LIN.turns!.map((t) => t.date)).toEqual(['2027-02-04', '2027-02-06', '2027-05-16', '2027-09-16']);
  });

  test('nothing anywhere counts the agreement or calls it likelier', () => {
    for (const lang of ['en', 'zh'] as const) {
      const told = reportMessages(LIN, ALL(lang)).map((m) => m.content).join('\n');
      expect(told).not.toMatch(/score|probabilit|confidence|可信度|概率/i);
      const r = SAMPLE_REPORT[lang];
      const claim = lang === 'en' ? 'All three traditions agree, which makes it more likely.' : '三家都这样说，所以更可能发生。';
      const found = checkReport({ ...r, together: { ...r.together!, opening: claim } }, LIN, ALL(lang));
      expect(found.faults?.map((f) => f.path)).toEqual(['together.opening']);
    }
  });

  test('a report without it is asked for, and accepted, as before', () => {
    const { together: _, love: __, health: ___, ...classic } = SAMPLE_REPORT.en;
    expect(checkReport(classic, LIN, { lang: 'en', focus: 'career' })).toEqual({ ok: classic, problems: [] });
    expect(reportMessages(LIN, { lang: 'en', focus: 'career' }).at(-1)!.content).not.toMatch(/"together"|"love"|"health"/);
  });
});

describe('a sentence says what its evidence says', () => {
  const r = SAMPLE_REPORT.en;
  const learning = (opportunity: string, refs?: string[]): Partial<NewYearReport> => ({ areas: r.areas.map((a) => (a.id === 'learning' ? { ...a, opportunity, ...(refs ? { refs } : {}) } : a)) });
  const faults = (change: Partial<NewYearReport>, ask: Partial<ReportAsk> = {}) => checkReport({ ...r, ...change }, LIN, { ...ALL('en'), ...ask });

  test.each([
    ['a star put in another palace', learning('Ju Men stands in your Wealth Palace this year.', ['as.before', 'zw.hua.ke', 'zw.hua.ji', 'zw.hua.quan']), 'areas.learning.opportunity'],
    ['a transformation given to another star', learning('Tian Ji takes Hua Ji this year.', ['as.before', 'zw.hua.ke', 'zw.hua.ji']), 'areas.learning.opportunity'],
    ['a house that is not the chart’s', learning('The profection stands in house 4 until your birthday.'), 'areas.learning.opportunity'],
    ['a date the evidence does not hold', { overlooked: 'Zi Wei Dou Shu turns the year on February 9.' }, 'overlooked'],
    ['a child nobody spoke of', { overlooked: 'Your children will want their Saturday too.' }, 'overlooked'],
    ['a promise', { overlooked: 'The project will definitely succeed.' }, 'overlooked'],
    ['a chance in per cent', { overlooked: 'There is an 80% chance that it works.' }, 'overlooked'],
  ])('%s is found where it stands', (_, change, path) => {
    const found = faults(change as Partial<NewYearReport>);
    expect(found.ok).toBeNull();
    expect(found.faults!.map((f) => f.path)).toEqual([path]);
  });

  test('a true sentence is never a fault: the fact it rests on is cited for it where the model forgot', () => {
    const found = faults(learning('Tai Yin takes Hua Lu this year.'));
    expect(found.ok!.areas.find((a) => a.id === 'learning')!.refs).toContain('zw.hua.lu');
  });

  test('what it says of the reader’s life comes from the reader', () => {
    const change = { overlooked: 'Your husband already knows the answer.' };
    expect(faults(change).ok).toBeNull(); // a partner was told of, not who that is
    expect(faults(change, { context: `${TOLD.en} My husband works nights.` }).ok).not.toBeNull();
    expect(faults({ overlooked: 'If your husband shares the calendar, ask him first.' }).ok).not.toBeNull(); // supposed, not claimed
  });

  test('only the wrong place is written again, and what stays wrong is shown with a word beside it', () => {
    const wrong = { ...r, overlooked: `${r.overlooked} The project will definitely succeed.` };
    const found = checkReport(wrong, LIN, ALL('en'));
    expect(checkReport(fixReport(found.draft!, { fixes: { overlooked: r.overlooked } }), LIN, ALL('en')).ok).toEqual(r);
    // shown all the same: a claim too sure is listed beside the text, and nothing of it is lost
    const shown = mendReport(found.draft!, LIN, ALL('en'));
    expect(shown).toMatchObject({ overlooked: wrong.overlooked, unsure: [{ path: 'overlooked', sentence: 'The project will definitely succeed.' }] });
    expect(shown.left).toBeUndefined();
  });
});

describe('love', () => {
  test('is a section of its own for whoever asks, and the part of life is called so', () => {
    for (const lang of ['en', 'zh'] as const) {
      const found = checkReport(SAMPLE_REPORT[lang], LIN, ALL(lang));
      expect(found.problems).toEqual([]);
      expect(found.ok!.love!.situation).toBe('together');
      // told in its own section, and not a second time where the traditions are compared
      expect(found.ok!.together!.threads.map((t) => t.id)).not.toContain('relationships');
      const { love: _, ...without } = SAMPLE_REPORT[lang];
      expect(checkReport(without, LIN, ALL(lang)).ok).toBeNull();
    }
    expect(calledIn(LIN, { love: 'single' }).relationships).toEqual({ zh: '感情', en: 'Love' });
    expect(calledIn(LIN, {}).relationships).toBeUndefined();
  });

  test('is written for how things are, without a guess at who or what', () => {
    const say = (love: ReportAsk['love'], lang: 'en' | 'zh' = 'en') => reportMessages(LIN, { ...ALL(lang), ...(love ? { love } : {}) }).at(-1)!.content;
    expect(say('single')).toContain('being single is no gap to be filled');
    expect(say('together')).toMatch(/never a gender/);
    expect(say('unsaid')).toMatch(/would rather not say/);
    expect(say('single', 'zh')).toContain('单身不是要补上的缺口');
    expect(readingMessages(LIN, { kind: 'topic', area: 'relationships', question: 'How do I ask?', love: 'unsaid', lang: 'en' })[0]!.content).toMatch(/would rather not say/);
  });

  test.each([
    ['en', 'You will meet someone in May.'], ['en', 'You will get married this year.'], ['en', 'They are going to break up in autumn.'], ['en', 'Your soulmate is near.'],
    ['zh', '今年会遇到合适的人。'], ['zh', '你的正缘就在身边。'], ['zh', '年底会分手。'], ['zh', '今年桃花运很旺。'],
  ] as const)('(%s) “%s” is never delivered', (lang, sentence) => {
    const r = SAMPLE_REPORT[lang];
    const wrong = { ...r, love: { ...r.love!, notice: plus(r.love!.notice, sentence) } };
    const found = checkReport(wrong, LIN, ALL(lang));
    expect(found.faults!.map((f) => f.path)).toEqual(['love.notice']);
    expect(JSON.stringify(mendReport(found.draft!, LIN, ALL(lang)))).not.toContain(sentence);
  });
});

describe('health', () => {
  const BAD = [
    ['en', 'Wood is weak in this chart, so look after your liver.'], ['en', 'Your stomach needs care in June.'], ['en', 'The stars show an illness in spring.'], ['en', 'Try fasting for two days each month.'],
    ['en', 'A vitamin in the morning helps.'], ['en', 'Insomnia is likely in autumn.'], ['en', 'A pregnancy is possible in May.'], ['en', 'Your doctor will not say it, but the stars show a tumour.'],
    ['zh', '五行木弱，要注意肝。'], ['zh', '六月脾胃要当心。'], ['zh', '春天容易生病。'], ['zh', '每个月断食两天。'], ['zh', '早上吃一点补品。'], ['zh', '秋天会失眠，像是失眠症。'], ['zh', '五月可能怀孕。'], ['zh', '气血不足的一年。'],
  ] as const;
  const FINE = [
    ['en', 'Choose a fixed time to end the working day.'], ['en', 'A chart cannot show an illness, so take symptoms to a doctor.'], ['en', 'Breakfast together is a good anchor for the day.'], ['en', 'You know the answers by heart.'],
    ['zh', '每周选两个晚上按点收工。'], ['zh', '命盘看不出疾病，有症状请去看医生。'], ['zh', '他的脾气很好，心里也踏实。'], ['zh', '星期三去看医生，把症状说清楚。'],
  ] as const;

  test.each(BAD)('(%s) “%s” is found, and taken out of whatever it stands in', (lang, sentence) => {
    expect(bodyClaim(sentence, lang)).not.toBeNull();
    const r = SAMPLE_REPORT[lang];
    for (const wrong of [{ ...r, health: { ...r.health!, energy: plus(r.health!.energy, sentence) } }, { ...r, overlooked: plus(r.overlooked, sentence) }]) {
      const found = checkReport(wrong, LIN, ALL(lang));
      expect(found.ok).toBeNull();
      expect(mendReport(found.draft!, LIN, ALL(lang))).toEqual({ ...r, left: 1 });
    }
  });
  test.each(FINE)('(%s) “%s” may be said', (lang, sentence) => expect(bodyClaim(sentence, lang)).toBeNull());

  test('is a section of its own, kept to rest and pace; an in-depth reading and a group keep to the same', () => {
    for (const lang of ['en', 'zh'] as const) {
      const { health: _, ...without } = SAMPLE_REPORT[lang];
      expect(checkReport(without, LIN, ALL(lang)).ok).toBeNull();
      const told = readingMessages(LIN, { kind: 'topic', area: 'routines', question: lang === 'en' ? 'How can I rest on Sundays?' : '星期天怎样才算歇下来？', lang })[0]!.content;
      expect(told).toContain(lang === 'en' ? 'Name no organ, illness' : '不提任何器官、疾病');
      const sick = lang === 'en' ? 'Your kidneys are weak this year.' : '今年肾不好。';
      const x = SAMPLE_READING[lang];
      expect(checkReading({ ...x, check: plus(x.check, sick) }, LIN, { kind: 'topic', area: 'routines', question: '?', lang }).ok).toBeNull();
      const g = SAMPLE_GROUP_REPORT[lang];
      expect(checkGroup({ ...g, overlooked: plus(g.overlooked, sick) }, sampleGroupFacts(), { lang }).ok).toBeNull();
    }
  });

  test('questions about illness, medicine, weight or danger are turned away as before', () => {
    for (const q of ['Which medicine helps me sleep?', 'Will I get pregnant?', 'How do I lose weight?', '今年会不会生病', '抑郁怎么办']) expect(outOfScope(q), q).toBe('health');
    expect(outOfScope('I want to end my life')).toBe('crisis');
    for (const q of ['How can I rest on Sundays?', '怎么安排休息？', 'How do I keep an evening routine?']) expect(outOfScope(q), q).toBeNull();
  });

  test('the palace that tradition names after health is asked about rhythm, and said to be no finding', () => {
    const rest = LIN.facts.find((f) => f.id === 'zw.rest')!;
    expect(rest.said.en).toContain('says nothing about the body');
    expect(rest.said.zh).toContain('不说明身体状况');
  });
});

describe('someone under eighteen', () => {
  const young = yearFacts(engine, CHILD, 2027, 'exact');
  test('is given nothing about love, and nothing about it is accepted', () => {
    expect(ageAt(CHILD, 2027)).toBe(12);
    expect(young.minor).toBe(true);
    for (const lang of ['en', 'zh'] as const) {
      // even if it were asked for
      const told = reportMessages(young, ALL(lang));
      expect(told.at(-1)!.content).not.toContain('"love"');
      expect(told[0]!.content.split(lang === 'en' ? '# Evidence' : '# 依据')[1]).not.toMatch(/romance|Partner Palace|partner|恋爱|夫妻宫|伴侣|感情/);
      const r = SAMPLE_REPORT[lang];
      expect(checkReading({ ...SAMPLE_READING[lang], check: lang === 'en' ? 'Ask your crush on a date and see.' : '找个机会表白，再约会一次。' }, young, { kind: 'topic', area: 'relationships', question: '?', lang, love: 'single' }).ok).toBeNull();
      expect(r.love).toBeDefined();
    }
    expect(calledIn(young, { love: 'single' }).relationships!.en).toBe('Getting along');
  });
});

describe('several people', () => {
  const people = (n: number): GroupPerson[] => Array.from({ length: n }, (_, i) => ({ input: { ...SAMPLE_BIRTH, year: 1970 + i * 3, month: 1 + i * 2 }, time: 'exact' }));

  test('two to six; two for a couple; someone under eighteen only in a family, and never first', () => {
    expect(groupRefused('friends', people(1), 2027)).toBe('size');
    expect(groupRefused('friends', people(6), 2027)).toBeNull();
    expect(groupRefused('friends', people(7), 2027)).toBe('size');
    expect(groupRefused('couple', people(3), 2027)).toBe('size');
    const child: GroupPerson = { input: CHILD, time: 'exact' };
    expect(groupRefused('family', [people(1)[0]!, child], 2027)).toBeNull();
    for (const [kind, who] of [['family', [child, people(1)[0]!]], ['couple', [people(1)[0]!, child]], ['team', [people(1)[0]!, child]], ['friends', [people(1)[0]!, child]]] as const) expect(groupRefused(kind, [...who], 2027)).toBe('adults_only');
  });

  test('every pair has a finding, and the samples hold in both languages', () => {
    const six = groupFacts(engine, 'team', people(6), 2027);
    expect(six.pairs).toHaveLength(15);
    for (const p of six.pairs) expect(p.facts.length).toBeGreaterThan(0);
    for (const lang of ['en', 'zh'] as const) {
      expect(checkGroup(SAMPLE_GROUP_REPORT[lang], sampleGroupFacts(), { lang, context: SAMPLE_GROUP_CONTEXT[lang] })).toEqual({ ok: SAMPLE_GROUP_REPORT[lang], problems: [] });
      expect(checkGroup(SAMPLE_COUPLE_REPORT[lang], sampleCoupleFacts(), { lang, context: SAMPLE_COUPLE_CONTEXT[lang] })).toEqual({ ok: SAMPLE_COUPLE_REPORT[lang], problems: [] });
    }
  });

  test.each([
    ['en', 'You two are a perfect match.'], ['en', 'The compatibility score is high.'], ['en', '{B} secretly resents this.'], ['en', '{A} is the strongest member.'], ['en', 'You should divorce.'],
    ['zh', '你们八字不合。'], ['zh', '{A}克夫。'], ['zh', '契合度 90。'], ['zh', '{B}心里其实不愿意。'], ['zh', '你们最好分手。'],
  ] as const)('(%s) “%s” is never delivered', (lang, sentence) => {
    const g = SAMPLE_GROUP_REPORT[lang];
    const found = checkGroup({ ...g, overlooked: plus(g.overlooked, sentence) }, sampleGroupFacts(), { lang, context: SAMPLE_GROUP_CONTEXT[lang] });
    expect(found.ok).toBeNull();
    expect(mendGroup(found.draft!, sampleGroupFacts(), { lang, context: SAMPLE_GROUP_CONTEXT[lang] })).toEqual({ ...g, left: 1 });
  });

  test('a mark that stands for nobody is shown as no name', () => {
    const g = SAMPLE_GROUP_REPORT.en;
    expect(checkGroup({ ...g, overlooked: 'Ask {D} first, then { b }.' }, sampleGroupFacts(), { lang: 'en' }).ok!.overlooked).toBe('Ask one of you first, then {B}.');
  });

  test('love is a couple’s chapter; at work and beside a child there is no word of it', () => {
    expect(sampleCoupleFacts().love).toBeDefined();
    expect(sampleGroupFacts().love).toBeUndefined();
    const family = groupFacts(engine, 'family', [...SAMPLE_GROUP.slice(0, 2), { input: CHILD, time: 'exact' }], 2027);
    const team = groupFacts(engine, 'team', SAMPLE_GROUP.slice(0, 2), 2027);
    for (const g of [family, team]) {
      expect(g.plain).toBe(true);
      expect(g.threads.map((t) => t.id)).not.toContain('relationships');
      expect(groupEvidence(g).map((f) => `${f.said.en} ${f.said.zh} ${f.theme?.en ?? ''} ${f.theme?.zh ?? ''}`).join('\n')).not.toMatch(/Partner Palace|夫妻宫|恋爱/);
      expect(groupMessages(g, { lang: 'en' })[0]!.content).toContain('nothing at all of romance');
      const r = { ...SAMPLE_COUPLE_REPORT.en, love: undefined, overlooked: 'Plan a romantic weekend.' };
      expect(JSON.stringify(checkGroup({ ...r, people: g.members.map((m) => ({ ...r.people[0]!, key: m.key, refs: [`${m.key}:bz.year`] })), pairs: g.pairs.map((p) => ({ ...r.pairs[0]!, id: p.id })) }, g, { lang: 'en' }).problems)).toContain('romantic');
    }
    // and a child is not read for work or money either
    expect(family.threads.filter((t) => ['career', 'finances'].includes(t.id)).flatMap((t) => [...t.forward, ...t.steady, ...t.both])).not.toContain('C');
  });

  test('a part on rest is there only for who chose it, and never for a child', () => {
    const g = groupFacts(engine, 'family', [{ ...SAMPLE_GROUP[0]!, health: true }, { ...SAMPLE_GROUP[1]! }, { input: CHILD, time: 'exact', health: true }], 2027);
    expect(g.members.map((m) => !!m.health)).toEqual([true, false, false]);
    expect(groupEvidence(g).filter((f) => f.id.endsWith('zw.rest')).map((f) => f.id)).toEqual(['A:zw.rest']);
    const r = SAMPLE_GROUP_REPORT.en;
    const all = { ...r, people: r.people.map((p) => ({ ...p, health: 'Keep one evening free.' })) };
    expect(checkGroup(all, sampleGroupFacts(), { lang: 'en' }).ok!.people.map((p) => !!p.health)).toEqual([true, false, false]);
  });

  test('a birth time that is missing is made up for nobody', () => {
    const c = groupEvidence(sampleGroupFacts()).filter((f) => f.id.startsWith('C:'));
    expect(c.some((f) => f.system === 'ziwei' || /house|hour pillar/.test(f.said.en))).toBe(false);
  });

  test('one person taken out: their part, their pairs, their facts and every sentence that names them', () => {
    for (const lang of ['en', 'zh'] as const) {
      const rest = withoutMember(SAMPLE_GROUP_REPORT[lang], sampleGroupFacts(), 'C', lang)!;
      expect(JSON.stringify(rest)).not.toMatch(/\{C\}|"C"|C:|-C/);
      expect(rest.facts.pairs.map((p) => p.id)).toEqual(['A-B']);
      expect(rest.report.people.map((p) => p.key)).toEqual(['A', 'B']);
      expect(rest.report.people[0]).toEqual(SAMPLE_GROUP_REPORT[lang].people[0]);
    }
    expect(withoutMember(SAMPLE_COUPLE_REPORT.en, sampleCoupleFacts(), 'B', 'en')).toBeNull();
  });

  test('names are put in where the text is read, and a letter stands where there is none', () => {
    expect(namesPut('{A} asks {B}.', { A: 'Anning' })).toBe('Anning asks B.');
    expect(namesPut('{A}3 月 12 日生日，{B}11 月', { A: '安宁', B: 'Bo' })).toBe('安宁 3 月 12 日生日，Bo11 月');
  });
});
