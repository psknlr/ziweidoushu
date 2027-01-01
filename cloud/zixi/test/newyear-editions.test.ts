/**
 * The two later editions of the New Year report on the server: what each costs, what a group's request may hold, how a
 * long or interrupted text gets through, and how a text with a few wrong sentences is put right without being lost.
 * Over SQLite, with a stand-in for the model. Everyone in here is invented.
 */
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Sql } from '../src/history.js';
import { askOf, matchReport, newYearRules, profileDigest, type NewYearDeps } from '../src/newyear.js';
import { NewYearJobs, ModelError, type JobAsk, type JobDeps, type Said } from '../src/newyear-jobs.js';
import { NEW_YEAR_RULES, NewYearLedger, priceOf, type NewYearRules, type StartAsk } from '../src/newyear-ledger.js';
import { SAMPLE_BIRTH, SAMPLE_PRESET, SAMPLE_READING, SAMPLE_REPORT, sampleFacts } from '../../../apps/web/src/components/newyear/sample.js';
import { SAMPLE_COUPLE_CONTEXT, SAMPLE_COUPLE_REPORT, SAMPLE_GROUP, SAMPLE_GROUP_CONTEXT, SAMPLE_GROUP_REPORT } from '../../../apps/web/src/components/newyear/group-sample.js';

const database = (): Sql => {
  const db = new DatabaseSync(':memory:');
  return {
    exec(query, ...bindings) {
      const statement = db.prepare(query);
      if (/^\s*SELECT/i.test(query)) {
        const rows = statement.all(...(bindings as never[])) as Record<string, unknown>[];
        return { toArray: () => rows };
      }
      statement.run(...(bindings as never[]));
      return { toArray: () => [] };
    },
  };
};
const uuid = () => crypto.randomUUID();
vi.setConfig({ testTimeout: 30_000 }); // each group's charts are computed anew, and a busy runner is slow at it
beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => undefined));

describe('what the editions cost', () => {
  const ANN = 'usr_ann';
  const open = (rules: Partial<NewYearRules>, sql = database()) => {
    const ledger = new NewYearLedger(sql, { ...NEW_YEAR_RULES, campaignOn: true, grantsOn: true, generationOn: true, ...rules });
    let now = 1_000;
    const ask = (more: Partial<StartAsk> = {}, unlimited = false) => {
      const id = uuid();
      return { id, ...ledger.start(ANN, { id, kind: 'report', digest: id, profile: 'p', ...more }, unlimited, ++now) };
    };
    const end = (id: string, state: 'completed' | 'released' = 'completed') => ledger.settle(ANN, id, state, ++now);
    return { ledger, sql, ask, end, status: () => ledger.status(ANN, false, ++now) };
  };

  test('a price is one of four things, and anything else is off', () => {
    expect(priceOf('free')).toEqual({ free: true, cost: null });
    expect(priceOf(' Free:2 ')).toEqual({ free: true, cost: 2 });
    expect(priceOf('3')).toEqual({ free: false, cost: 3 });
    for (const v of ['off', '', undefined, '0', 'free:0', '-1', '1.5', 'free:', 'yes']) expect(priceOf(v)).toBeNull();
    expect(newYearRules({ NEWYEAR_COMBINED: 'free', NEWYEAR_GROUP: 'free:2' })).toMatchObject({ combined: { free: true }, group: { cost: 2 } });
    expect(newYearRules({})).toMatchObject({ combined: null, group: null });
  });

  test('the free report is the combined one; there is one, and no second', () => {
    const s = open({ combined: priceOf('free') });
    expect(s.status()).toMatchObject({ gift: 'ready', combined: { free: 'ready', cost: null } });
    const first = s.ask({ combined: true });
    expect(first).toMatchObject({ outcome: 'ok', job: { basis: 'gift' } });
    expect(s.status().combined).toEqual({ free: 'held', cost: null });
    expect(s.ask({ combined: true })).toMatchObject({ outcome: 'gift_unavailable', job: { id: first.id } });
    s.end(first.id);
    expect(s.status()).toMatchObject({ gift: 'used', combined: { free: 'used' } });
    expect(s.ask({ combined: true }).outcome).toBe('gift_unavailable');
    expect(s.ask().outcome).toBe('gift_unavailable');
  });

  test('whoever had the earlier report may have it written anew, once; a failure gives it back', () => {
    const s = open({ combined: priceOf('free') });
    s.end(s.ask().id); // the report as it was
    expect(s.status()).toMatchObject({ gift: 'used', combined: { free: 'ready' } });
    const lost = s.ask({ combined: true });
    expect(lost).toMatchObject({ outcome: 'ok', job: { basis: 'upgrade' } });
    s.end(lost.id, 'released');
    const anew = s.ask({ combined: true });
    expect(anew).toMatchObject({ outcome: 'ok', job: { basis: 'upgrade' } });
    s.end(anew.id);
    expect(s.status()).toMatchObject({ report: anew.id, combined: { free: 'used' } });
    expect(s.ask({ combined: true }).outcome).toBe('gift_unavailable');
  });

  test('for credits: as many as it says, held, then spent, and given back when it fails', () => {
    const s = open({ group: priceOf('free:2'), combined: priceOf('3') });
    for (const friend of ['b', 'c']) s.ledger.award(`usr_${friend}`, ANN, 1);
    expect(s.status()).toMatchObject({ available: 4, group: { free: 'ready', cost: 2 }, combined: { free: 'never', cost: 3 } });
    const free = s.ask({ kind: 'group' });
    expect(free).toMatchObject({ outcome: 'ok', job: { basis: 'group-gift' } });
    s.end(free.id);
    const second = s.ask({ kind: 'group' });
    expect(second).toMatchObject({ outcome: 'ok', job: { basis: 'credit' }, status: { held: 2, available: 2 } });
    expect(s.ask({ kind: 'report', combined: true }).outcome).toBe('invite_required'); // three are asked, two are there
    s.end(second.id, 'released');
    expect(s.status()).toMatchObject({ held: 0, spent: 0, available: 4 });
    const combined = s.ask({ combined: true });
    expect(combined).toMatchObject({ outcome: 'ok', job: { basis: 'credit' } });
    s.end(combined.id);
    expect(s.status()).toMatchObject({ spent: 3, available: 1, gift: 'ready' }); // the free report as it was is still there
    // a reading still costs one
    const reading = s.ask({ kind: 'reading', report: combined.id });
    expect(reading).toMatchObject({ outcome: 'ok', status: { held: 1, available: 0 } });
    s.end(reading.id);
    expect(s.ledger.audit === undefined).toBe(false);
  });

  test('credits that were bought are never drawn on for either', () => {
    const s = open({ group: priceOf('1'), combined: priceOf('1') });
    expect(s.ask({ kind: 'group', paid: true }).outcome).toBe('invite_required');
    expect(s.ask({ combined: true, paid: true }).outcome).toBe('invite_required');
  });

  test('off: neither is offered, and everything else is as it was', () => {
    const s = open({});
    expect(s.status()).toMatchObject({ combined: null, group: null, gift: 'ready' });
    expect(s.ask({ kind: 'group' }).outcome).toBe('generation_off');
    expect(s.ask({ combined: true }).outcome).toBe('generation_off');
    expect(s.ask()).toMatchObject({ outcome: 'ok', job: { basis: 'gift' } });
  });

  test('a ledger from before them opens as it was: every balance stands', () => {
    const sql = database();
    const before = open({}, sql);
    before.ledger.award('usr_b', ANN, 1);
    const report = before.ask();
    before.end(report.id);
    before.end(before.ask({ kind: 'reading', report: report.id }).id);
    const after = open({ combined: priceOf('free'), group: priceOf('free:2') }, sql);
    expect(after.status()).toMatchObject({ earned: 2, spent: 1, available: 1, gift: 'used', report: report.id, combined: { free: 'ready' }, group: { free: 'ready' } });
  });

  test('a super VIP has both without a number', () => {
    const s = open({ combined: priceOf('2'), group: priceOf('2') });
    for (const more of [{ kind: 'group' as const }, { combined: true }]) expect(s.ask(more, true)).toMatchObject({ outcome: 'ok', job: { basis: 'vip' } });
  });
});

describe('what may be asked', () => {
  const PEOPLE = SAMPLE_GROUP.map((p, i) => ({ ...p, agreed: i > 0 }));
  const group = (more: Record<string, unknown> = {}, of: Record<string, unknown> = {}) => askOf({ requestId: uuid(), type: 'group', lang: 'en', preset: SAMPLE_PRESET, group: { kind: 'family', people: PEOPLE, ...of }, ...more });
  const report = (more: Record<string, unknown> = {}) => askOf({ requestId: uuid(), type: 'report', lang: 'en', input: SAMPLE_BIRTH, preset: SAMPLE_PRESET, time: 'exact', focus: 'career', ...more });

  test('a group: birth details and letters, and nothing else of anyone', () => {
    const named = PEOPLE.map((p, i) => ({ ...p, name: ['Anning', 'Bo', 'Grandma Qin'][i], note: 'x' }));
    const got = group({}, { people: named }) as { ask: JobAsk };
    expect(JSON.stringify(got)).not.toMatch(/Anning|Bo"|Grandma|note/);
    expect(got.ask.group!.people).toHaveLength(3);
  });

  test.each([
    ['one person', {}, { people: PEOPLE.slice(0, 1) }, 'size'],
    ['seven', {}, { people: [...PEOPLE, ...PEOPLE, PEOPLE[1]] }, 'size'],
    ['three in a couple', {}, { kind: 'couple' }, 'size'],
    ['a kind there is not', {}, { kind: 'strangers' }, 'group'],
    ['someone who was not said to agree', {}, { people: PEOPLE.map((p, i) => (i === 2 ? { ...p, agreed: undefined } : p)) }, 'agreed'],
    ['someone whose agreement is only a word', {}, { people: PEOPLE.map((p) => ({ ...p, agreed: 'yes' })) }, 'agreed'],
    ['a child in a team', {}, { kind: 'team', people: [PEOPLE[0], { ...PEOPLE[1], input: { ...PEOPLE[1]!.input, year: 2015 } }] }, 'adults_only'],
    ['a child who comes first', {}, { people: [{ ...PEOPLE[0], input: { ...PEOPLE[0]!.input, year: 2015 } }, PEOPLE[1]] }, 'adults_only'],
    ['a birth date that is none', {}, { people: [PEOPLE[0], { ...PEOPLE[1], input: { ...PEOPLE[1]!.input, month: 13 } }] }, 'birth'],
    ['a mark for nobody', { context: '{D} comes too.' }, {}, 'context'],
    ['a name in braces', { context: '{Anning} comes too.' }, {}, 'context'],
  ])('not %s', (_, more, of, error) => expect(group(more, of)).toEqual({ error }));

  test('a part on rest is never taken for a child', () => {
    const got = group({}, { people: [PEOPLE[0], { ...PEOPLE[1], health: true, input: { ...PEOPLE[1]!.input, year: 2015 } }] }) as { ask: JobAsk };
    expect(got.ask.group!.people[1]!.health).toBeUndefined();
  });

  test('love: one of three answers, and from an adult only; health: a plain yes', () => {
    expect((report({ love: 'single', health: true, combined: true }) as { ask: JobAsk }).ask).toMatchObject({ love: 'single', health: true, combined: true });
    expect(report({ love: 'complicated' })).toEqual({ error: 'love' });
    const young = { ...SAMPLE_BIRTH, year: 2011 };
    expect(report({ love: 'single', input: young })).toEqual({ error: 'adults_only' });
    expect((report({ health: 'yes', input: young }) as { ask: JobAsk }).ask).not.toHaveProperty('health');
    const reading = (r: Record<string, unknown>, more: Record<string, unknown> = {}) => report({ type: 'reading', reportId: uuid(), reading: { kind: 'topic', question: 'How do I start?', ...r }, ...more });
    expect((reading({ area: 'relationships', love: 'unsaid' }) as { ask: JobAsk }).ask.reading!.love).toBe('unsaid');
    expect((reading({ area: 'career', love: 'unsaid' }) as { ask: JobAsk }).ask.reading).not.toHaveProperty('love');
    expect(reading({ area: 'relationships', love: 'single' }, { input: young })).toEqual({ error: 'adults_only' });
    expect(reading({ area: 'routines', question: 'Which medicine helps me sleep?' })).toEqual({ error: 'out_of_scope', scope: 'health' });
  });

  test('how rough a time is: one of those offered, and only with an approximate time', () => {
    expect((report({ time: 'approximate', spread: 30 }) as { ask: JobAsk }).ask.spread).toBe(30);
    expect((report({ time: 'approximate' }) as { ask: JobAsk }).ask).not.toHaveProperty('spread');
    for (const bad of [{ time: 'approximate', spread: 999 }, { time: 'exact', spread: 30 }]) expect(report(bad)).toEqual({ error: 'spread' });
  });

  test('a report from before is still the same chart to a reading asked today', async () => {
    const { ask } = report() as { ask: JobAsk };
    const old = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([ask.input, ask.preset, ask.time, ask.year])))), (b) => b.toString(16).padStart(2, '0')).join('');
    expect(await profileDigest(ask)).toBe(old);
  });
});

describe('a report brought back on another device, and one checked before paying', () => {
  const of = (facts: object, love?: string) => askOf({ requestId: uuid(), type: 'reading', lang: 'en', restoredFacts: facts, preset: SAMPLE_PRESET, time: 'exact', focus: 'career', reportId: uuid(), reading: { kind: 'topic', area: 'relationships', question: 'What should we talk about?', ...(love ? { love } : {}) } });

  test('its facts say whether love may be asked about; without that it is the plain reading', () => {
    expect(of(sampleFacts(), 'single')).toMatchObject({ ask: { reading: { love: 'single' } } });
    expect(of({ ...sampleFacts(), minor: true }, 'single')).toEqual({ error: 'adults_only' });
    const { threads: _, ...before } = sampleFacts();
    const plain = of(before, 'single');
    expect('ask' in plain && plain.ask.reading).not.toHaveProperty('love');
  });

  test('a group cannot be asked for from facts', () => {
    expect(askOf({ requestId: uuid(), type: 'group', lang: 'en', preset: SAMPLE_PRESET, restoredFacts: sampleFacts() })).toHaveProperty('error');
  });

  test('the check before paying knows a rough time by its range', async () => {
    const chart = { input: SAMPLE_BIRTH, preset: SAMPLE_PRESET, time: 'approximate', spread: 30 };
    const a = askOf({ ...chart, requestId: uuid(), type: 'report', lang: 'en', focus: 'career' });
    const kept = 'ask' in a ? await profileDigest(a.ask) : '';
    const deps = { ledger: async (_: string, b: { digest: string }) => ({ ok: b.digest === kept }) } as unknown as NewYearDeps;
    const check = async (more: object) => (await matchReport(new Request('https://x/', { method: 'POST', body: JSON.stringify({ ...chart, reportId: uuid(), ...more }) }), deps)).json();
    expect(await check({})).toEqual({ matched: true });
    expect(await check({ spread: 60 })).toEqual({ matched: false });
    expect(await check({ spread: 7 })).toEqual({ error: 'fields' });
  });
});

describe('writing', () => {
  type Line = { role: string; content: string };
  const AUTH = { pass: 'p', headers: {} };
  function desk(answer: (messages: Line[], call: number) => Said | Promise<Said>) {
    const sql = database();
    const calls: Line[][] = [];
    const settled: string[] = [];
    let clock = Date.UTC(2027, 0, 1);
    const deps: JobDeps = {
      now: () => clock, model: 'Tao-R1', schedule: async () => undefined, pause: async () => undefined,
      settle: async (_, state) => { settled.push(state); return 'ok'; },
      ask: async (messages) => { calls.push(messages as Line[]); return answer(messages as Line[], calls.length); },
    };
    const jobs = new NewYearJobs(sql, deps);
    const id = uuid();
    return {
      sql, calls, settled, id, jobs, pass: (ms: number) => void (clock += ms),
      again: () => new NewYearJobs(sql, deps),
      write: async (ask: JobAsk) => { await jobs.start(id, ask, AUTH); await jobs.run(); return jobs.view(id)!; },
    };
  }
  const whole = (v: unknown): Said => ({ text: JSON.stringify(v), end: 'whole' });
  const GROUP = (lang: 'en' | 'zh'): JobAsk => ({ kind: 'group', year: 2027, lang, input: SAMPLE_GROUP[0]!.input, preset: SAMPLE_PRESET, time: 'exact', focus: 'family', context: SAMPLE_GROUP_CONTEXT[lang], group: { kind: 'family', people: SAMPLE_GROUP } });
  const COUPLE = (lang: 'en' | 'zh'): JobAsk => ({ ...GROUP(lang), context: SAMPLE_COUPLE_CONTEXT[lang], group: { kind: 'couple', people: SAMPLE_GROUP.slice(0, 2) } });
  const REPORT = (lang: 'en' | 'zh'): JobAsk => ({ kind: 'report', year: 2027, lang, input: SAMPLE_BIRTH, preset: SAMPLE_PRESET, time: 'exact', focus: 'career', combined: true, love: 'together', health: true, context: 'my manager, my team, a colleague, my partner 主管 同事 团队 伴侣' });

  test.each(['en', 'zh'] as const)('a group’s reading and a couple’s (%s) arrive, and the birth details are gone', async (lang) => {
    for (const [ask, sample] of [[GROUP(lang), SAMPLE_GROUP_REPORT[lang]], [COUPLE(lang), SAMPLE_COUPLE_REPORT[lang]]] as const) {
      const d = desk(() => whole(sample));
      expect(await d.write(ask)).toMatchObject({ state: 'completed', result: { kind: 'group', report: sample } });
      expect(d.calls).toHaveLength(1);
      expect(d.settled).toEqual(['completed']);
      const kept = JSON.stringify(d.sql.exec('SELECT * FROM ny_work').toArray());
      expect(kept).not.toMatch(/"(?:input|gender|city)\\?"/);
      expect(JSON.stringify(d.calls)).not.toMatch(/杭州|成都|1988-03-12|1986/); // the model is given the findings, never the birth details
    }
  });

  test.each([['en', 'cut'], ['zh', 'broken']] as const)('a long group text (%s) that keeps being %s is written on to its last word', async (lang, end) => {
    const more = lang === 'en' ? ' Write down what was agreed, and look at it again together when the quarter ends.' : '把说好的事写下来，等到季度结束的时候再一起回看。';
    const g = SAMPLE_GROUP_REPORT[lang];
    const long = { ...g, letter: g.letter.map((t) => t + more.repeat(60)), pairs: g.pairs.map((p) => ({ ...p, text: p.text + more.repeat(60) })), quarters: g.quarters.map((q) => ({ ...q, text: q.text + more.repeat(40) })) };
    const text = JSON.stringify(long);
    const d = desk((messages) => {
      const at = messages.length > 2 ? messages.at(-2)!.content.length : 0;
      return { text: text.slice(at, at + 6000), end: at + 6000 >= text.length ? 'whole' : end };
    });
    const view = await d.write(GROUP(lang));
    expect(d.calls.length).toBeGreaterThan(2);
    expect(view.result).toMatchObject({ report: long });
  });

  test('stopped half way by a closed page or a restart, it goes on from what is kept', async () => {
    const text = JSON.stringify(SAMPLE_GROUP_REPORT.en);
    const d = desk((messages, call) => {
      if (call === 2) throw new ModelError('sign_in');
      const at = messages.length > 2 ? messages.at(-2)!.content.length : 0;
      return { text: text.slice(at, at + 9000), end: at + 9000 >= text.length ? 'whole' : 'cut' };
    });
    expect(await d.write(GROUP('en'))).toMatchObject({ state: 'pending', needsPass: true });
    const next = d.again();
    await next.renew(d.id, AUTH);
    await next.run();
    expect(next.view(d.id)).toMatchObject({ state: 'completed', result: { report: SAMPLE_GROUP_REPORT.en } });
  });

  test('a few wrong sentences: only their places are asked for again, and the rest stands', async () => {
    const r = SAMPLE_REPORT.en;
    const wrong = { ...r, overlooked: `${r.overlooked} You will meet someone in May.`, health: { ...r.health!, rest: `${r.health!.rest} Your liver needs rest.` } };
    const d = desk((_, call) => (call === 1 ? whole(wrong) : whole({ fixes: { overlooked: r.overlooked, 'health.rest': r.health!.rest } })));
    expect(await d.write(REPORT('en'))).toMatchObject({ state: 'completed', result: { report: r } });
    expect(d.calls).toHaveLength(2);
    const asked = d.calls[1]!.at(-1)!.content;
    expect(asked).toContain('"overlooked"');
    expect(asked).toContain('"health.rest"');
    expect(asked).not.toContain('"title"');
  });

  test('and when the model cannot put them right, or stops: they are taken out, and everything else is delivered', async () => {
    const g = SAMPLE_GROUP_REPORT.en;
    const wrong = { ...g, overlooked: `${g.overlooked} {A} is the strongest member.` };
    const stubborn = desk((_, call) => (call === 1 ? whole(wrong) : whole({ fixes: { overlooked: wrong.overlooked } })));
    expect(await stubborn.write(GROUP('en'))).toMatchObject({ state: 'completed', result: { report: g } });
    expect(stubborn.calls).toHaveLength(3);
    for (const fail of [() => { throw new ModelError('model'); }, () => { throw new ModelError('sign_in'); }, (): Said => ({ text: '', end: 'filtered' }), (): Said => ({ text: 'Sorry.', end: 'whole' })]) {
      const d = desk((_, call) => (call === 1 ? whole(wrong) : fail()));
      expect(await d.write(GROUP('en'))).toMatchObject({ state: 'completed', result: { report: g } });
    }
  });

  test('near the end of its time a text that is whole is delivered without them rather than given up', async () => {
    const r = SAMPLE_REPORT.zh;
    const wrong = { ...r, overlooked: `${r.overlooked}今年一定会升职。` };
    const d = desk((_, call) => { if (call === 1) d.pass(NEW_YEAR_RULES.jobMs - 300_000); return whole(wrong); });
    expect(await d.write(REPORT('zh'))).toMatchObject({ state: 'completed', result: { report: r } });
    expect(d.calls).toHaveLength(1);
  });

  test('a part that is missing is not made up: it is written again, and given up at no cost in the end', async () => {
    const { love: _, ...without } = SAMPLE_REPORT.en;
    const d = desk(() => whole(without));
    expect(await d.write(REPORT('en'))).toMatchObject({ state: 'released', reason: 'check' });
    expect(d.calls).toHaveLength(3);
    expect(d.calls[1]!.at(-1)!.content).toContain('love.notice is missing');
    expect(d.settled).toEqual(['released']);
  });

  test('a job queued before there were editions is written as it was asked', async () => {
    const { together: _, love: __, health: ___, ...classic } = SAMPLE_REPORT.en;
    const { combined: _c, love: _l, health: _h, ...old } = REPORT('en');
    const d = desk(() => whole(classic));
    expect(await d.write(old)).toMatchObject({ state: 'completed', result: { kind: 'report', report: classic } });
    expect(d.calls[0]!.at(-1)!.content).not.toContain('"together"');
  });

  test('an in-depth reading on love is told how things are, and one wrong sentence does not cost it', async () => {
    const { classics: _, ...x } = SAMPLE_READING.en; // on another subject other passages are chosen; what the model leaves out is filled in
    const d = desk((_, call) => (call === 1 ? whole({ ...x, check: `${x.check} You will meet the one.` }) : whole({ fixes: { check: x.check } })));
    const { combined: _c, love: _l, health: _h, ...base } = REPORT('en');
    const view = await d.write({ ...base, kind: 'reading', report: uuid(), reading: { kind: 'topic', area: 'relationships', question: 'How do I say what I want?', love: 'single' } });
    expect(view).toMatchObject({ state: 'completed', result: { reading: x } });
    expect(JSON.stringify(d.calls[0])).toMatch(/classics: q1/);
    expect(d.calls[0]![0]!.content).toContain('being single is no gap to be filled');
  });
});
