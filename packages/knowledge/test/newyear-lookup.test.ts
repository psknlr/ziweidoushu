/** What is looked up before a New Year text is written: it has to answer to this chart, be fit to pass on, and be to the point. */
import { describe, expect, test } from 'vitest';
import { FORBIDDEN, ROMANCE_WORDS, ZiweiEngine, bodyClaim, chartLines, classicsFor, groupFacts, yearFacts, type BirthInput } from '@ziwei/core';
import { ALL_ENTRIES, areasIn, cleanNote, newYearLookup, newYearNotes } from '@ziwei/knowledge';

const engine = new ZiweiEngine('quanshu-default');
const LIN: BirthInput = { year: 1994, month: 9, day: 16, hour: 4, minute: 30, gender: 'female', city: '杭州' };
const chartOf = (input: BirthInput) => { const c = engine.fromBirth(input); return { features: engine.features(c), bazi: engine.bazi(c), astro: engine.astro(c), year: 2027 }; };
const facts = yearFacts(engine, LIN, 2027, 'exact');
const look = (more: Partial<Parameters<typeof newYearNotes>[0]> = {}) => newYearNotes({ facts: facts.facts, areas: ['career'], chart: chartOf(LIN), most: 18, ...more });

describe('the notes', () => {
  test('each answers to a fact or to the birth chart, and each tradition has its share', () => {
    const notes = look();
    expect(notes).toHaveLength(18);
    for (const system of ['ziwei', 'bazi', 'astro']) expect(notes.filter((n) => n.system === system).length, system).toBeGreaterThanOrEqual(4);
    for (const n of notes) for (const r of n.refs) expect(facts.facts.some((f) => f.id === r), r).toBe(true);
    // the year's own ten god and transformations are always among them
    expect(notes.flatMap((n) => n.refs)).toEqual(expect.arrayContaining(['bz.year', 'zw.hua.ji']));
    for (const n of notes.filter((x) => x.system === 'ziwei' && x.refs.some((r) => r.startsWith('zw.hua.')))) {
      const f = facts.facts.find((x) => x.id === n.refs.find((r) => r.startsWith('zw.hua.')))!;
      expect(n.entry.entities).toEqual(expect.arrayContaining([f.fields.star]));
    }
  });

  test('another part of life, another question, another month and another person bring others', () => {
    const ids = (x: ReturnType<typeof look>) => x.map((n) => n.entry.id);
    const career = ids(look());
    expect(ids(look({ areas: ['relationships'] }))).not.toEqual(career);
    expect(ids(look({ areas: [], words: '我想把存款和房贷理清楚' }))).not.toEqual(ids(look({ areas: [] })));
    expect(ids(look({ month: 3, most: 12 }))).not.toEqual(ids(look({ month: 9, most: 12 })));
    expect(ids(newYearNotes({ facts: yearFacts(engine, { ...LIN, year: 1979, month: 2 }, 2027, 'exact').facts, areas: ['career'], chart: chartOf({ ...LIN, year: 1979, month: 2 }), most: 18 }))).not.toEqual(career);
    expect(areasIn('How do I ask my manager for a day off to rest?')).toEqual(['career', 'routines']);
  });

  test('a month is told nothing of another month', () => {
    for (const month of [1, 6, 12]) for (const n of look({ month, chart: undefined })) for (const r of n.refs) expect(facts.facts.find((f) => f.id === r)!.months ?? [month], r).toContain(month);
  });

  test('nothing in any of them is what a text may not say', () => {
    for (const e of ALL_ENTRIES) {
      const t = cleanNote(e, false);
      for (const s of t.split(/(?<=[。;；])/)) expect(bodyClaim(s, 'zh') ?? FORBIDDEN.zh.exec(s)?.[0] ?? null, `${e.id}: ${s}`).toBeNull();
      expect(t, e.id).not.toMatch(/[「」]|男命|女命/);
      expect(t.length).toBeLessThanOrEqual(270);
      expect(cleanNote(e, true), e.id).not.toMatch(ROMANCE_WORDS.zh);
    }
  });

  test('without a time of birth only what the facts hold is looked up', () => {
    const f = yearFacts(engine, LIN, 2027, 'unknown');
    const notes = newYearNotes({ facts: f.facts, areas: ['career'], most: 18 });
    expect(notes.length).toBeGreaterThan(4);
    for (const n of notes) { expect(n.system).not.toBe('ziwei'); expect(n.refs.length).toBeGreaterThan(0); }
  });
});

test('in one piece: the notes, and old passages that the page does not print', () => {
  for (const lang of ['en', 'zh'] as const) {
    const chosen = classicsFor(facts, 'career');
    const text = newYearLookup({ facts: facts.facts, areas: ['career'], chart: chartOf(LIN), most: 18 }, { facts, chosen, lang });
    expect(text).toContain(lang === 'en' ? 'Notes of the tradition' : '传统注解');
    expect(text).toContain(lang === 'en' ? 'Other old passages' : '同样对得上这张盘的古籍');
    expect(text.length).toBeLessThan(8000);
  }
});

test('several people: the notes are of each one’s year and of what lies between two', () => {
  const g = groupFacts(engine, 'family', [{ input: LIN, time: 'exact' }, { input: { ...LIN, year: 1990, month: 3 }, time: 'unknown' }], 2027);
  const all = [...g.members.flatMap((m) => m.facts.facts), ...g.pairs.flatMap((p) => p.facts)];
  const whose = new Set(newYearNotes({ facts: all, areas: ['family'], plain: true, most: 13 }).flatMap((n) => n.refs.map((r) => r.split(':')[0])));
  expect(whose).toContain('A');
  expect(whose).toContain('B');
});

test('the birth chart is told whole, in both languages, and for a child without a word of love', () => {
  const lines = chartLines(engine, LIN, 2027);
  expect(lines.filter((l) => /宫：/.test(l.zh))).toHaveLength(11);
  expect(lines.filter((l) => /柱/.test(l.zh))).toHaveLength(4);
  expect(lines.map((l) => l.en).join('\n')).not.toMatch(/[\u4e00-\u9fff]/);
  expect(chartLines(engine, { ...LIN, year: 2014 }, 2027).map((l) => `${l.zh}${l.en}`).join()).not.toMatch(/夫妻宫|Partner Palace/);
});
