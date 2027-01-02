/** A text is shown however it came out: with parts missing, cut short, or with sentences the chart does not confirm. */
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { checkGroup, checkReading, checkReport, mendGroup, mendReading, mendReport, type GroupReport, type NewYearReading, type NewYearReport, type ReportLang } from '@ziwei/core';
import { GroupScroll, YearScroll } from '../src/components/newyear/Scroll.js';
import { REPORT_TABS, ReadingText, ReportView } from '../src/components/newyear/parts.js';
import { SAMPLE_ASK, SAMPLE_READING, SAMPLE_REPORT, sampleFacts } from '../src/components/newyear/sample.js';
import { SAMPLE_COUPLE_REPORT, SAMPLE_GROUP_REPORT, SAMPLE_NAMES, sampleCoupleFacts, sampleGroupFacts } from '../src/components/newyear/group-sample.js';
import { groupText } from '../src/lib/newyear-group.js';
import { aboutText, reportText, type SavedReport } from '../src/lib/newyear.js';
import { linesOf } from '../src/lib/share-lines.js';

const facts = sampleFacts();
const draw = (e: ReactElement): string => renderToStaticMarkup(e);
const tidy = (html: string): void => {
  expect(html).not.toMatch(/undefined|null|\[object/);
  expect(html).not.toMatch(/<(p|dd|dt|h[1-4]|li|dl|blockquote|aside|b)(?: [^>]*)?><\/\1>/); // no name with nothing under it, and no empty line
};
const pages = (report: NewYearReport, lang: ReportLang): string[] => [
  draw(h(YearScroll, { lang, look: 'parchment', name: '', report, facts, focus: 'career', basis: true })),
  ...REPORT_TABS.filter(([id]) => id !== 'scroll' && id !== 'readings').map(([tab]) => draw(h(ReportView, { lang, name: '', report, facts, focus: 'career', tab, onTab: () => undefined, expert: true, onExpert: () => undefined, onEvidence: () => undefined, onAsk: () => undefined, onAction: () => undefined, checkIn: '2027-02-01', now: 2, readings: null, scroll: null }))),
];
const ASK = { combined: true, love: 'together', health: true, focus: 'career' } as const;
const report = (raw: unknown, lang: ReportLang): NewYearReport => { const c = checkReport(raw, facts, { ...ASK, lang }); return mendReport((c.ok ?? c.draft)!, facts, { ...ASK, lang }); };

describe.each(['en', 'zh'] as const)('in %s', (lang) => {
  const r = SAMPLE_REPORT[lang];
  test.each([
    ['only its letter', { letter: r.letter }],
    ['only its months, and no seasons', { title: r.title, months: r.months }],
    ['a few parts empty', { ...r, overlooked: '', together: { ...r.together!, opening: '', threads: r.together!.threads.slice(0, 1) }, love: { text: r.love!.text }, areas: r.areas.slice(0, 2), seasons: r.seasons.slice(0, 1), months: r.months.slice(0, 5), actions: [{ title: 'x' }, 'y'], questions: [] }],
    ['nothing but one paragraph', { letter: r.letter[0] }],
  ])('a report with %s is a whole page', (_, raw) => {
    const got = report(raw, lang);
    const all = pages(got, lang);
    for (const html of all) tidy(html);
    for (const t of got.letter) expect(all[0]).toContain(draw(h('p', null, t)).slice(3, -4));
    for (const m of got.months.filter((x) => x.observation)) expect(all.join('')).toContain(draw(h('p', null, m.observation)).slice(3, -4));
    expect(reportText({ id: 'x', user: 'u', name: '', at: 0, lang, focus: 'career', model: '', chart: null, facts, report: got, readings: [] } as SavedReport)).toContain(got.letter[0] ?? got.title);
  });

  test('what was left out and what the chart does not confirm is said, once, with the sentence itself', () => {
    const [bad, odd] = lang === 'en' ? ['You will get married in May.', 'Po Jun stands in your Career Palace.'] : ['你五月一定会结婚。', '破军坐在你的官禄宫。'];
    const got = report({ ...r, overlooked: `${r.overlooked} ${bad} ${odd}` }, lang);
    const html = pages(got, lang)[0]!;
    expect(html).not.toContain(bad);
    expect(html.split(odd)).toHaveLength(3); // where it stands, and in the list
    expect(html).toContain(lang === 'en' ? 'One sentence was left out' : '有 1 句话已略去');
    expect(aboutText(got, lang).join('\n')).toContain(odd);
    // and a picture to share is never made of such a line
    expect(linesOf({ ...got, unsure: [{ path: 'title', sentence: got.title, why: '' }] }, facts, lang, '').some((l) => l.id === 'title')).toBe(false);
  });

  test('a reading with only its answer', () => {
    const x = SAMPLE_READING[lang];
    const ask = { ...SAMPLE_ASK[lang], lang };
    const c = checkReading({ answer: x.answer[0] }, facts, ask);
    const got: NewYearReading = mendReading((c.ok ?? c.draft)!, facts, ask);
    expect(got.short).toBe(true);
    const html = draw(h(ReadingText, { lang, reading: got, onEvidence: () => undefined }));
    tidy(html);
    expect(html).toContain(lang === 'en' ? 'nothing was used for it' : '没有扣除任何次数');
    tidy(draw(h(YearScroll, { lang, look: 'bamboo', name: 'L', report: r, facts, focus: 'career', basis: false, readings: [{ id: 'a', at: 0, lang, ask, reading: got }] })));
  });

  test.each([['family', SAMPLE_GROUP_REPORT[lang], sampleGroupFacts()], ['couple', SAMPLE_COUPLE_REPORT[lang], sampleCoupleFacts()]] as const)('a %s reading with half of it missing', (_, g, of) => {
    for (const raw of [{ letter: g.letter }, { ...g, people: g.people.slice(0, 1), pairs: [], quarters: g.quarters.slice(0, 2), agreements: [], talk: [], overlooked: '' }]) {
      const c = checkGroup(raw, of, { lang });
      const got: GroupReport = mendGroup((c.ok ?? c.draft)!, of, { lang });
      const html = draw(h(GroupScroll, { lang, look: 'night', report: got, facts: of, names: SAMPLE_NAMES[lang], basis: true }));
      tidy(html);
      expect(html).not.toMatch(/\{[A-F]\}/);
      expect(groupText({ lang, names: SAMPLE_NAMES[lang], facts: of, report: got, at: 0 })).toContain(lang === 'en' ? 'ZiXi 2027' : '紫析 2027');
    }
  });
});
