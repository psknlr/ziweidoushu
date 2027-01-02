/**
 * New Year readings for several people in the page, the sections on love and health, and the sheets that are kept. Everyone
 * in here is invented.
 */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { namesPut, withoutBirthdays, type GroupReport } from '@ziwei/core';
import { Confirm, EMPTY_FORM, ReportView, tabsOf, type ProfileChoice } from '../src/components/newyear/parts.js';
import { EMPTY_GROUP, GroupConfirm, askedOf, newPerson, type GroupForm } from '../src/components/newyear/GroupView.js';
import { planOf } from '../src/components/newyear/NewYearView.js';
import { GroupScroll, YearScroll } from '../src/components/newyear/Scroll.js';
import { SAMPLE_COUPLE_REPORT, SAMPLE_GROUP, SAMPLE_GROUP_REPORT, SAMPLE_NAMES, sampleCoupleFacts, sampleGroupFacts } from '../src/components/newyear/group-sample.js';
import { SAMPLE_BIRTH, SAMPLE_PRESET, SAMPLE_REPORT, sampleFacts } from '../src/components/newyear/sample.js';
import { T } from '../src/components/newyear/words.js';
import { keepsake } from '../src/lib/keepsake.js';
import { reportText } from '../src/lib/newyear.js';
import { priceNow } from '../src/lib/newyear-status.js';

const nothing = () => undefined;
const plain = (html: string): string => html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const ANN = 'usr_ann';

describe('asking and keeping', () => {
  const api = vi.fn();
  let lib: typeof import('../src/lib/newyear-group.js');
  let user: string | null = ANN;
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    api.mockReset();
    user = ANN;
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
    vi.doMock('../src/lib/taochronos.js', () => ({ zixiApi: api, refreshQuota: vi.fn(async () => true), getTaoAccount: () => ({ state: user ? 'in' : 'out', me: user ? { user } : null }) }));
    lib = await import('../src/lib/newyear-group.js');
    return () => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      vi.doUnmock('../src/lib/taochronos.js');
    };
  });
  const NAMES = ['Anning', 'Bo', 'Grandma Qin'];
  const asked = { kind: 'family' as const, preset: SAMPLE_PRESET, context: 'Anning and Bo share a flat. Grandma Qin {comes} in spring; Bobby is the cat.', people: SAMPLE_GROUP.map((p, i) => ({ name: NAMES[i]!, input: p.input, time: p.time, agreed: true })) };
  const done = () => ({ ok: true, status: 200, state: 'completed', result: { kind: 'group', lang: 'en', facts: sampleGroupFacts(), report: SAMPLE_GROUP_REPORT.en, model: 'Tao-R1', at: 1_800_000_000_000 } });
  const arrive = async () => {
    api.mockResolvedValueOnce({ ok: true, status: 202, outcome: 'ok' });
    expect(await lib.askGroup(asked, 'en')).toEqual({ ok: true });
    api.mockResolvedValueOnce(done());
    await vi.advanceTimersByTimeAsync(2600);
    return lib.groups.get().groups[0]!;
  };

  test('the names never leave the device, in the note either', async () => {
    const saved = await arrive();
    const body = JSON.stringify(api.mock.calls[0]![2]);
    expect(body).not.toMatch(/Anning|Grandma|"Bo"|\bBo\b/);
    expect(api.mock.calls[0]![2].context).toBe('{A} and {B} share a flat. {C}  comes  in spring; Bobby is the cat.');
    expect(saved.names).toEqual({ A: 'Anning', B: 'Bo', C: 'Grandma Qin' });
  });

  test('once it is here, nobody’s birth details are', async () => {
    await arrive();
    const kept = localStorage.getItem(lib.GROUPS_KEY)!;
    expect(kept).not.toMatch(/"input"|"gender"|杭州/);
    expect(lib.groups.get().waiting).toEqual([]);
  });

  test('one person taken out goes from the server and from here; if the server cannot be told, nothing changes', async () => {
    const g = await arrive();
    api.mockResolvedValueOnce({ ok: false, status: 0 });
    expect(await lib.takeOut(g.id, 'C')).toBe(false);
    expect(lib.groups.get().groups[0]).toEqual(g);
    api.mockResolvedValueOnce({ ok: true, status: 200 });
    expect(await lib.takeOut(g.id, 'C')).toBe(true);
    expect(api).toHaveBeenLastCalledWith('DELETE', `/api/newyear/jobs/${g.id}`);
    expect(JSON.stringify(lib.groups.get().groups[0])).not.toMatch(/Grandma|\{C\}|"C:/);
  });

  test('deleted: for good, and only once the server has been told', async () => {
    const g = await arrive();
    api.mockResolvedValueOnce({ ok: false, status: 503 });
    expect(await lib.deleteGroup(g.id)).toBe(false);
    api.mockResolvedValueOnce({ ok: true, status: 200 });
    expect(await lib.deleteGroup(g.id)).toBe(true);
    expect(api).toHaveBeenLastCalledWith('DELETE', `/api/newyear/jobs/${g.id}?report=1`);
    expect(lib.groups.get().groups).toEqual([]);
  });

  test('another account on the same browser sees none of it; a refusal leaves nobody’s details behind', async () => {
    await arrive();
    expect(lib.groupsOf(lib.groups.get(), 'usr_ben')).toEqual({ groups: [], waiting: [] });
    api.mockResolvedValueOnce({ ok: true, status: 200, outcome: 'invite_required' });
    expect(await lib.askGroup(asked, 'en')).toEqual({ ok: false, why: 'invite_required' });
    expect(lib.groups.get().waiting).toEqual([]);
  });

  test('saved as text: with the names, and the chart details only when asked for', async () => {
    const g = await arrive();
    const text = lib.groupText(g);
    for (const part of [...g.report.letter, g.report.overlooked, ...g.report.pairs.map((p) => p.text), ...g.report.quarters.map((q) => q.plan)]) expect(text).toContain(namesPut(part, g.names));
    expect(text).not.toMatch(/\{[A-F]\}|^> /m);
    expect(lib.groupText(g, true)).toMatch(/^> .*Day Master/m);
  });
});

describe('the form for several people', () => {
  const PROFILES: ProfileChoice[] = [{ id: 'p', label: 'Ann', born: '1994-09-16', input: SAMPLE_BIRTH }];
  const typed = (id: number, more: Partial<ReturnType<typeof newPerson>> = {}) => ({ ...newPerson(id), name: `P${id}`, date: '1990-02-03', hour: '08:15', gender: 'female' as const, time: 'exact' as const, agreed: true, ...more });
  const form = (people: GroupForm['people'], kind: GroupForm['kind'] = 'family'): GroupForm => ({ kind, people, context: '' });

  test('nothing is asked for until everyone has a name, birth details, a time and their own tick', () => {
    expect(askedOf(EMPTY_GROUP, PROFILES, SAMPLE_PRESET)).toEqual({ missing: true });
    for (const lacking of [{ name: ' ' }, { date: '' }, { hour: '' }, { gender: '' as const }, { time: '' as const }, { agreed: false }]) expect(askedOf(form([typed(1), typed(2, lacking)]), PROFILES, SAMPLE_PRESET), JSON.stringify(lacking)).toEqual({ missing: true });
    const ok = askedOf(form([typed(1, { profile: 'p' }), typed(2, { time: 'unknown', hour: '', health: true })]), PROFILES, SAMPLE_PRESET);
    expect(ok).toMatchObject({ asked: { people: [{ input: SAMPLE_BIRTH }, { time: 'unknown', health: true, input: { year: 1990, hour: 12 } }] } });
  });

  test('someone under eighteen: in a family only, never first, and without a part on rest', () => {
    const child = typed(2, { date: '2015-05-05', health: true });
    expect(askedOf(form([typed(1), child]), PROFILES, SAMPLE_PRESET)).toMatchObject({ asked: { people: [{}, { agreed: true }] } });
    expect((askedOf(form([typed(1), child]), PROFILES, SAMPLE_PRESET) as { asked: { people: object[] } }).asked.people[1]).not.toHaveProperty('health');
    for (const f of [form([typed(1), child], 'friends'), form([child, typed(1)])]) expect(askedOf(f, PROFILES, SAMPLE_PRESET)).toEqual({ refused: 'adults_only' });
  });

  test('says who sees the names, how long the details stay, and what each person agrees to', () => {
    for (const lang of ['en', 'zh'] as const) {
      const html = plain(renderToStaticMarkup(createElement(GroupConfirm, { lang, form: form([typed(1), typed(2), typed(3, { date: '2015-05-05' })]), onForm: nothing, profiles: PROFILES, preset: SAMPLE_PRESET, cost: 2, unlimited: false, available: 4, busy: false, problem: null, onCreate: nothing, onBack: nothing })));
      for (const t of [T.groupNameNote, T.groupStore, T.groupOwn, T.groupAgreed, T.groupAgreedChild, T.groupChildren, T.groupHealth, T.groupHealthOther]) expect(html).toContain(t[lang]);
      expect(html).toContain(lang === 'en' ? 'Create it for 2 credits' : '用 2 次创建');
    }
  });
});

describe('love and health in the form for one person', () => {
  const at = (lang: 'en' | 'zh', input = SAMPLE_BIRTH, more = {}) => plain(renderToStaticMarkup(createElement(Confirm, { lang, profiles: [{ id: 'p', label: 'Ann', born: 'x', input }], form: { ...EMPTY_FORM, profile: 'p', ...more }, onForm: nothing, unlimited: false, busy: false, problem: null, onCreate: nothing, onProfile: nothing, onSample: nothing })));
  test('are there to be chosen, by name, and neither is chosen for anyone', () => {
    expect(EMPTY_FORM).toMatchObject({ love: '', health: false });
    for (const [lang, words] of [['en', ['Love', 'I’m single', 'I have a partner', 'I’d rather not say', 'Health', 'Add a health section']], ['zh', ['感情', '单身', '有伴侣', '不说明', '健康', '加写一章健康']]] as const) for (const w of words) expect(at(lang)).toContain(w);
  });
  test('love is not offered to someone under eighteen', () => {
    const young = { ...SAMPLE_BIRTH, year: 2011 };
    expect(at('zh', young)).not.toMatch(/感情|单身|伴侣/);
    expect(at('en', young)).not.toMatch(/Love|single|partner/);
    expect(at('en', young)).toContain('Getting along');
  });
});

test('what the next report is, and what it takes', () => {
  const b = { gift: 'ready', combined: null, available: 0, unlimited: false } as const;
  expect(planOf(b)).toEqual({ combined: false, cost: 0 });
  expect(planOf({ ...b, combined: { free: 'ready', cost: null } })).toEqual({ combined: true, cost: 0 });
  expect(planOf({ ...b, gift: 'used', combined: { free: 'ready', cost: null } })).toEqual({ combined: true, cost: 0 });
  expect(planOf({ ...b, gift: 'used', combined: { free: 'used', cost: null } })).toBeNull();
  expect(planOf({ ...b, gift: 'used', combined: { free: 'used', cost: 2 }, available: 2 })).toEqual({ combined: true, cost: 2 });
  expect(planOf({ ...b, combined: { free: 'never', cost: 2 }, available: 2 })).toEqual({ combined: false, cost: 0 });
  expect(priceNow({ free: 'held', cost: 1 }, { available: 9, unlimited: false })).toBeNull();
});

describe('the sheets', () => {
  const everything = (r: object): string[] => Object.values(r).flatMap((v): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap((x) => (typeof x === 'string' ? [x] : everything(x as object))) : v && typeof v === 'object' ? everything(v) : []));
  const TAGS = /^(?:ziwei|bazi|astro|career|finances|relationships|family|learning|routines|single|together|unsaid|[A-F](?:-[A-F])?|[A-F:-]*(?:zw|bz|as|all)\..*|q\d|all|end)$/;

  test('every word of a report is on the sheet, in every look and both languages', () => {
    for (const lang of ['en', 'zh'] as const) {
      const report = SAMPLE_REPORT[lang];
      const { questions: _, ...shown } = report; // those are asked in the readings
      for (const look of ['parchment', 'bamboo', 'night'] as const) {
        const html = plain(renderToStaticMarkup(createElement(YearScroll, { lang, look, name: 'Lin', report, facts: sampleFacts(), focus: 'career', basis: false })));
        for (const t of everything(shown)) if (!TAGS.test(t)) expect(html).toContain(t);
        expect(html).toContain(T.notMedical[lang]);
        expect(html).toContain(T.generated[lang]);
        expect(html).toContain({ en: 'A Classic-Inspired New Year’s Interpretation', zh: '循典问新年' }[lang]);
      }
    }
  });

  test('and every word of a group’s, with the names in it and no chart detail unless asked for', () => {
    for (const lang of ['en', 'zh'] as const) {
      for (const [report, facts] of [[SAMPLE_GROUP_REPORT[lang], sampleGroupFacts()], [SAMPLE_COUPLE_REPORT[lang], sampleCoupleFacts()]] as const) {
        const at = (basis: boolean) => plain(renderToStaticMarkup(createElement(GroupScroll, { lang, look: 'bamboo', report: report as GroupReport, facts, names: SAMPLE_NAMES[lang], basis })));
        for (const t of everything(report)) if (!TAGS.test(t)) for (const basis of [true, false]) expect(at(basis).includes(namesPut(basis ? t : withoutBirthdays(t, facts, lang), SAMPLE_NAMES[lang])), t.slice(0, 60)).toBe(true);
        expect(at(false)).not.toMatch(/\{[A-F]\}|sc-basis/);
        expect(at(true)).toContain('sc-basis');
      }
    }
  });

  test('love and health have tabs of their own, and are not told twice', () => {
    const r = SAMPLE_REPORT.en;
    expect(tabsOf(r).map(([id]) => id)).toEqual(['scroll', 'letter', 'together', 'classics', 'love', 'health', 'areas', 'months', 'charts', 'readings']);
    const { together: _, classics: ____, love: __, health: ___, ...classic } = r;
    expect(tabsOf(classic).map(([id]) => id)).toEqual(['scroll', 'letter', 'areas', 'months', 'charts', 'readings']);
    const areas = plain(renderToStaticMarkup(createElement(ReportView, { lang: 'en', name: '', report: r, facts: sampleFacts(), focus: 'career', tab: 'areas', onTab: nothing, expert: false, onExpert: nothing, onEvidence: nothing, checkIn: '', now: 0, readings: null, scroll: null })));
    expect(areas).not.toContain(r.areas.find((a) => a.id === 'relationships')!.headline);
  });

  test('a saved page needs nothing else and names nobody it should not', async () => {
    const sheet = renderToStaticMarkup(createElement(GroupScroll, { lang: 'zh', look: 'bamboo', report: SAMPLE_GROUP_REPORT.zh, facts: sampleGroupFacts(), names: SAMPLE_NAMES.zh, basis: false }));
    const page = await keepsake(sheet, { title: 'a <b> & "c"', lang: 'zh', look: 'bamboo' }, async () => 'data:image/webp;base64,AA==');
    expect(page).toContain('<title>a &#60;b&#62; &#38; &#34;c&#34;</title>');
    // the one kind of address in it is a link to where an old book can be read; nothing is fetched when the page is opened
    expect(page).toContain('<a class="sc-from" href="https://zh.wikisource.org/');
    expect(page.replace(/xmlns="[^"]*"|<a class="sc-from" href="[^"]*"/g, '')).not.toMatch(/https?:|<script|src=/);
    expect(page).toContain('--sc-tile:url(data:image/webp;base64,AA==)');
    expect(page).not.toMatch(/1988|1986|1958|杭州/);
    expect(page).toContain('秦奶奶');
  });

  test('the text file has every section, and what each month rests on', () => {
    const r = SAMPLE_REPORT.en;
    const text = reportText({ id: 'x', user: ANN, name: 'Lin', at: 1_800_000_000_000, lang: 'en', focus: 'career', model: 'Tao-R1', chart: null, facts: sampleFacts(), report: r, readings: [] });
    for (const t of [...r.love!.text, r.love!.say, ...r.health!.text, r.together!.opening, T.notMedical.en, '## A Classic-Inspired New Year’s Interpretation']) expect(text).toContain(t);
    expect(text.split('Month 6')[1]!.split('\n')[1]).toMatch(/^ {2}> /);
  });
});
