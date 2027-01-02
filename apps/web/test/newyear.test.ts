import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import type { NewYearReport } from '@ziwei/core';
import { SAMPLE_ASK, SAMPLE_BIRTH, SAMPLE_PRESET, SAMPLE_READING, SAMPLE_REPORT, sampleFacts } from '../src/components/newyear/sample.js';
import { CastleGame } from '../src/components/newyear/CastleGame.js';
import { NewYearCard } from '../src/components/newyear/NewYearCard.js';
import { TodayView } from '../src/components/TodayView.js';
import { EMPTY_FORM, formReady, Readings, ReportView, REPORT_TABS, type ReadingsProps } from '../src/components/newyear/parts.js';
import { buyWords, creditsCame, creditsLine, endedWords } from '../src/components/newyear/words.js';
import { readStatus, reserveReading, readingIntent, purchaseReading } from '../src/lib/newyear-pay.js';
import { PACK_TIERS } from '../src/lib/count-pack.js';
import { cardWords } from '../src/lib/qr-card.js';
import { getNewYear, noteNewYear, resetNewYear } from '../src/lib/newyear-status.js';

const ANN = 'usr_ann';
const status = { campaignOn: true, generationOn: true, perReferral: 2, gift: 'used', report: null, hasReport: true, unlimited: false, earned: 2, held: 0, spent: 0, available: 2, pending: [] };

describe('asking, waiting and keeping', () => {
  // the account, and what the site answers
  const api = vi.fn();
  let lib: typeof import('../src/lib/newyear.js');
  let user: string | null = ANN;
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    api.mockReset();
    user = ANN;
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
    vi.doMock('../src/lib/taochronos.js', () => ({ zixiApi: api, refreshQuota: vi.fn(async () => true), getTaoAccount: () => ({ state: user ? 'in' : 'out', me: user ? { user } : null }) }));
    lib = await import('../src/lib/newyear.js');
    return () => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      vi.doUnmock('../src/lib/taochronos.js');
    };
  });
  const chart = { input: SAMPLE_BIRTH, preset: SAMPLE_PRESET, time: 'exact', focus: 'career' } as const;
  const done = (id: string) => ({ ok: true, status: 200, id, state: 'completed', result: { kind: 'report', lang: 'en', focus: 'career', facts: sampleFacts(), report: SAMPLE_REPORT.en, model: 'Tao-R1', at: 1_800_000_000_000 } });

  test('a report is asked for once, waited for, and kept with the name that was never sent', async () => {
    api.mockResolvedValueOnce({ ok: true, status: 202, outcome: 'ok', balance: { ...status, gift: 'held' } });
    expect(await lib.askReport('Lin', chart, 'en')).toEqual({ ok: true });
    const [, , body] = api.mock.calls[0]!;
    expect(JSON.stringify(body)).not.toContain('Lin');
    expect(body).toMatchObject({ type: 'report', input: SAMPLE_BIRTH, time: 'exact' });
    const { id } = lib.shelf.get().waiting[0]!;
    api.mockResolvedValueOnce({ ok: true, status: 200, state: 'pending' }).mockResolvedValueOnce(done(id));
    await vi.advanceTimersByTimeAsync(2600);
    expect(lib.shelf.get().reports).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(5100);
    expect(lib.shelf.get()).toMatchObject({ waiting: [], reports: [{ id, name: 'Lin', user: ANN, chart }] });
    const calls = api.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(api.mock.calls.length).toBe(calls); // nothing on its way: nothing asked
  });

  test('no answer to the request: the same id is asked again, never a second one', async () => {
    api.mockResolvedValue({ ok: false, status: 0 });
    expect(await lib.askReport('', chart, 'en')).toEqual({ ok: true });
    expect(api.mock.calls[0]![2].requestId).toBe(api.mock.calls[1]![2].requestId);
    expect(lib.shelf.get().waiting).toHaveLength(1);
    // the site never got it: after a minute it is said to have ended, at no cost
    api.mockResolvedValue({ ok: false, status: 404 });
    await vi.advanceTimersByTimeAsync(70_000);
    expect(lib.shelf.get().waiting[0]!.ended).toEqual({ reason: 'timeout' });
  });

  test('a text that nothing was used for is kept as well, and known as such', async () => {
    api.mockResolvedValueOnce({ ok: true, status: 202, outcome: 'ok' });
    await lib.askReport('Lin', chart, 'en');
    const { id } = lib.shelf.get().waiting[0]!;
    const answer = done(id);
    api.mockResolvedValueOnce({ ...answer, uncounted: true, result: { ...answer.result, report: { ...SAMPLE_REPORT.en, short: true } } });
    await vi.advanceTimersByTimeAsync(2600);
    expect(lib.shelf.get()).toMatchObject({ waiting: [], reports: [{ id, uncounted: true, report: { short: true } }] });
  });

  test('another account on the same browser sees nothing of it', async () => {
    api.mockResolvedValueOnce({ ok: true, status: 202, outcome: 'ok' });
    await lib.askReport('', chart, 'en');
    expect(lib.shelfOf(lib.shelf.get(), 'usr_ben')).toEqual({ reports: [], waiting: [], draft: null });
    user = null;
    expect(await lib.askReport('', chart, 'en')).toEqual({ ok: false, why: 'sign_in' });
  });

  test('without a credit the question is kept for later, and nothing is left waiting', async () => {
    const report = { id: crypto.randomUUID(), user: ANN, name: '', at: 1, lang: 'en', focus: 'career', model: 'Tao-R1', chart, facts: sampleFacts(), report: SAMPLE_REPORT.en, readings: [] } as const;
    lib.shelf.set((s) => ({ ...s, reports: [report as never] }));
    api.mockResolvedValueOnce({ ok: true, status: 200, outcome: 'invite_required', balance: { ...status, available: 0 } });
    expect(await lib.askReading(report as never, SAMPLE_ASK.en, 'en')).toMatchObject({ ok: false, why: 'invite_required' });
    expect(lib.shelfOf(lib.shelf.get(), ANN)).toMatchObject({ waiting: [], draft: { ask: SAMPLE_ASK.en } });
    api.mockResolvedValueOnce({ ok: false, status: 422, error: 'out_of_scope', scope: 'health' });
    expect(await lib.askReading(report as never, SAMPLE_ASK.en, 'en')).toEqual({ ok: false, why: 'out_of_scope', scope: 'health' });
    // deleted only once the site knows
    api.mockResolvedValueOnce({ ok: false, status: 503 });
    expect(await lib.deleteReport(report.id)).toBe(false);
    expect(lib.shelf.get().reports).toHaveLength(1);
    api.mockResolvedValueOnce({ ok: true, status: 200 });
    expect(await lib.deleteReport(report.id)).toBe(true);
    expect(lib.shelf.get()).toMatchObject({ reports: [], draft: null });
  });

  test('paid readings need explicit consent, follow gifts and VIP, and only poll a lost request', async () => {
    const { noteNewYear: setBalance } = await import('../src/lib/newyear-status.js');
    const report = { id: crypto.randomUUID(), user: ANN, name: '', at: 1, lang: 'en', focus: 'career', model: 'Tao-R1', chart, facts: sampleFacts(), report: SAMPLE_REPORT.en, readings: [] } as const;
    api.mockResolvedValue({ status: 200, ok: true, outcome: 'invite_required' });
    for (const [available, unlimited, consent] of [[0, false, false], [1, false, true], [0, true, true]] as const) {
      setBalance({ ...status, available, unlimited });
      await lib.askReading(report as never, SAMPLE_ASK.en, 'en', consent);
      expect(api.mock.calls.at(-1)![2]).not.toHaveProperty('usePaid');
    }
    setBalance({ ...status, available: 0 });
    api.mockReset().mockResolvedValueOnce({ ok: false, status: 0 });
    await lib.askReading(report as never, SAMPLE_ASK.en, 'en', true);
    expect(api.mock.calls[0]![2].usePaid).toBe(true);
    expect(await lib.askReading(report as never, SAMPLE_ASK.en, 'en', true)).toMatchObject({ why: 'busy' });
    expect(api).toHaveBeenCalledTimes(1);
    api.mockResolvedValueOnce({ ok: true, status: 200, state: 'released', reason: 'payment' });
    await vi.advanceTimersByTimeAsync(3000);
    expect(api.mock.calls[1]).toEqual(['GET', '/api/newyear/jobs/' + api.mock.calls[0]![2].requestId]);
    expect(lib.shelf.get().waiting[0]!.ended).toEqual({ reason: 'payment' });
    expect(endedWords('payment', 'en')).toContain('Nothing was used');
    expect(endedWords('unknown', 'en')).not.toContain('Nothing was used');
  });

  test('checkout validates prices, keeps one retry ID per account and sends only the selected amount and ID', async () => {
    vi.stubGlobal('navigator', { locks: { request: (_: string, f: () => unknown) => f() } });
    const catalog = { sale: true, remaining: 1, total: 3, options: [{ amount: 3, price: '19.9' }] };
    expect(readStatus({ ...catalog, options: [{ amount: 3, price: '9.9' }] })).toBeNull();
    expect(readStatus({ ...catalog, remaining: 4 })).toBeNull();
    expect(readStatus({ ...catalog, sale: false, options: [] })?.remaining).toBe(1);
    await expect(reserveReading(ANN, { ...catalog, sale: false }, 3)).rejects.toThrow();
    const intent = await reserveReading(ANN, catalog, 3);
    expect(readingIntent('usr_ben')).toBeNull();
    await expect(reserveReading(ANN, catalog, 3)).rejects.toThrow();
    expect((await reserveReading(ANN, catalog, 3, intent.requestId)).requestId).toBe(intent.requestId);
    const link = { purchaseUrl: 'https://render.alipay.com/pay', qrCode: 'https://mobilecodec.alipay.com/qr', expiresAt: Date.now() + 60000 };
    const fetch = vi.fn().mockResolvedValueOnce(Response.json(link)).mockResolvedValueOnce(Response.json({ ...link, purchaseUrl: 'https://alipay.com.invalid' }));
    vi.stubGlobal('fetch', fetch);
    const signal = new AbortController().signal;
    expect(await purchaseReading(ANN, signal, intent)).toEqual(link);
    expect(fetch.mock.calls[0]![0]).toBe('/api/pay/newyear/purchase');
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ amount: 3, requestId: intent.requestId });
    await expect(purchaseReading(ANN, signal, intent)).rejects.toThrow();
    const qrImage = 'data:image/png;base64,AAAB';
    fetch.mockResolvedValueOnce(Response.json({ ...link, qrImage }));
    expect((await purchaseReading(ANN, signal, intent)).qrImage).toBe(qrImage);
    fetch.mockResolvedValueOnce(Response.json({ ...link, qrImage: 'data:image/svg+xml;base64,AAAB' }));
    expect(await purchaseReading(ANN, signal, intent)).toEqual(link);
    expect(JSON.stringify(readingIntent(ANN))).not.toContain('alipay');
  });

  test('a delayed or incomplete second frame cannot block or rewrite an Alipay link', async () => {
    const order = { purchaseUrl: 'alipays://platformapi/startapp?appId=1', qrCode: 'https://mobilecodec.alipay.com/qr', expiresAt: Date.now() + 60000 };
    const intent = { amount: 1, requestId: crypto.randomUUID(), initialTotal: 0 };
    const headers = { 'Content-Type': 'application/x-ndjson; charset=utf-8' };
    const encode = (s: string) => new TextEncoder().encode(s);
    let out!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({ start(controller) { out = controller; } });
    const fetch = vi.fn().mockResolvedValueOnce(new Response(stream, { headers }))
      .mockResolvedValueOnce(new Response(JSON.stringify(order) + '\n{', { headers }));
    vi.stubGlobal('fetch', fetch);
    const signal = new AbortController().signal;
    out.enqueue(encode(JSON.stringify(order) + '\n'));
    const link = await purchaseReading(ANN, signal, intent);
    expect(link.purchaseUrl).toBe(order.purchaseUrl);
    const qrImage = 'data:image/png;base64,AAAB';
    const tail = JSON.stringify({ qrImage, purchaseUrl: 'https://other.invalid' }) + '\n';
    out.enqueue(encode(tail.slice(0, 10)));
    out.enqueue(encode(tail.slice(10)));
    out.close();
    expect(await link.picture).toEqual({ qrImage });
    const interrupted = await purchaseReading(ANN, signal, intent);
    expect(interrupted.purchaseUrl).toBe(order.purchaseUrl);
    expect(await interrupted.picture).toEqual({ issue: 'network' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test('credits that came are said once, and never for what was there before', () => {
    expect(lib.newCredits(ANN, 4)).toBe(0);
    expect(lib.newCredits(ANN, 6)).toBe(2);
    expect(lib.newCredits(ANN, 6)).toBe(0);
  });

  test('what is stored is read back with care', () => {
    expect(lib.parseShelf('nonsense')).toMatchObject({ reports: [], waiting: [] });
    expect(lib.parseShelf('{"reports":[{"id":"x"},null],"waiting":"no","told":3}')).toEqual({ reports: [], waiting: [], draft: null, told: {} });
  });

  test('the exported file says that a model wrote it and what each part rests on', () => {
    const text = lib.reportText({ id: 'x', user: ANN, name: 'Lin', at: 1_800_000_000_000, lang: 'zh', focus: 'career', model: 'Tao-R1', chart: null, facts: sampleFacts(), report: SAMPLE_REPORT.zh, readings: [{ id: 'y', at: 1, lang: 'zh', ask: SAMPLE_ASK.zh, reading: SAMPLE_READING.zh }] });
    expect(text).toContain('内容由 AI 生成');
    expect(text).toContain('化忌');
    expect(text).toContain(SAMPLE_READING.zh.words);
    expect(text).not.toMatch(/\bzw\.|1994/);
  });
});

test('the balance is kept apart from everything else, and goes with the account', () => {
  noteNewYear({ ...status, available: '7', pending: [{ id: 'x' }] });
  expect(getNewYear().balance).toMatchObject({ gift: 'used', available: 0, pending: [] });
  noteNewYear({ limit: 3, used: 1 }); // the questions a day
  expect(getNewYear().balance?.earned).toBe(2);
  resetNewYear();
  expect(getNewYear()).toMatchObject({ balance: null, offer: { generationOn: true } });
});

test('signing out takes the balance with it', async () => {
  const { setTaoFetch, taoSignOut } = await import('../src/lib/taochronos.js');
  const store = await import('../src/lib/newyear-status.js'); // the same copy the account module has
  store.noteNewYear(status);
  setTaoFetch(async () => Response.json({ ok: true }));
  await taoSignOut();
  setTaoFetch(null);
  expect(store.getNewYear().balance).toBeNull();
});

const nothing = () => undefined;
const readings = (over: Partial<ReadingsProps>) => renderToStaticMarkup(createElement(Readings, {
  lang: 'en', report: SAMPLE_REPORT.en, focus: 'career', readings: [], ask: SAMPLE_ASK.en, onAskChange: nothing, saved: null, available: 2, perReferral: 2, campaignOn: true, unlimited: false, generationOn: true, busy: false, problem: null,
  open: null, onOpen: nothing, onStart: nothing, onSaveQuestion: nothing, onInvite: nothing, onEvidence: nothing, ...over,
}));

describe('the screens', () => {
  test('every part of a report is on the page, in both languages', () => {
    for (const lang of ['en', 'zh'] as const) {
      const report: NewYearReport = SAMPLE_REPORT[lang];
      const all = REPORT_TABS.map(([tab]) => renderToStaticMarkup(createElement(ReportView, { lang, name: 'Lin', report, facts: sampleFacts(), focus: 'career', tab, onTab: nothing, expert: true, onExpert: nothing, onEvidence: nothing, onAsk: nothing, onAction: nothing, checkIn: '2027-02-01', now: 3, readings: null, scroll: null }))).join('');
      const plain = all.replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
      for (const text of [report.title, ...report.letter, report.overlooked, ...report.systems.map((s) => s.text), ...report.areas.flatMap((a) => [a.headline, a.opportunity, a.constraint, a.action]), ...report.seasons, ...report.months.flatMap((m) => [m.observation, m.action]), ...report.actions.map((a) => a.title)]) expect(plain).toContain(text);
      expect(all).toContain('2027-02-04 09:46');
    }
  });

  test('a credit is used only by a button that says so; a super VIP is not told of invitations', () => {
    expect(readings({})).toContain('Get a career reading for 1 credit');
    expect(readings({ available: 0 })).toContain('Save my question and invite a friend');
    expect(readings({ available: 0, campaignOn: false })).not.toMatch(/invite|Earn \d/);
    const vip = readings({ unlimited: true, available: 2 });
    expect(vip).toContain('Unlimited with SVIP');
    expect(vip).toContain('Start reading');
    expect(vip).not.toMatch(/credit|invite/i);
    expect(readings({ generationOn: false })).not.toContain('for 1 credit');
    expect(readings({ ask: null, readings: [{ id: 'a', at: 1, lang: 'en', ask: SAMPLE_ASK.en, reading: SAMPLE_READING.en }] })).toContain('Reread');
  });

  test('nothing is chosen for the person: their profile, that it is theirs, and how sure the time is', () => {
    expect(formReady(EMPTY_FORM)).toBe(false);
    expect(formReady({ ...EMPTY_FORM, profile: 'p', time: 'exact' })).toBe(false);
    expect(formReady({ ...EMPTY_FORM, profile: 'p', time: 'exact', own: true })).toBe(true);
  });

  test('the words', () => {
    expect(buyWords({ kind: 'month', month: 8 }, 'en')).toBe('Get an August reading for 1 credit');
    expect(buyWords({ kind: 'month', month: 3 }, 'en')).toBe('Get a March reading for 1 credit');
    expect(creditsLine(1, 'en')).toBe('1 credit left');
    expect(creditsCame(2, 2, 'en')).toBe('2 reading credits added, plus 2 extra questions a day this month.');
    expect(endedWords('model', 'en')).toContain('Nothing was used');
  });
});

test('the New Year card carries the year, a greeting and the address: nothing of the person', () => {
  const words = cardWords('en', 3, 'https://zixi.impf.ai/?invite=abcd2345', true);
  expect(JSON.stringify(words)).not.toMatch(/abcd2345|credit/);
  expect(words.slogan).toContain('2027');
  expect(cardWords('zh', 3, 'https://zixi.impf.ai/', true).offer).toContain('年度报告');
});

test('the five packs shown are the five the site sells', () => {
  const toml = readFileSync(new URL('../../../cloud/zixi/wrangler.toml', import.meta.url), 'utf8');
  expect(/^ZIXI_PAY_TIERS = "([^"]+)"/m.exec(toml)?.[1]).toBe(PACK_TIERS.map((t) => `${t.amount}:${t.price}`).join(','));
  expect(PACK_TIERS.map((t) => [t.amount, t.price])).toEqual([[5, '9.9'], [20, '19.9'], [35, '29.9'], [75, '59.9'], [120, '100']]);
});

describe('the way in', () => {
  const nothing = () => {};
  const on = () => noteNewYear({ ...status, gift: 'ready', hasReport: false });
  beforeEach(() => {
    resetNewYear();
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    return () => vi.unstubAllGlobals();
  });
  const card = (place: 'chat' | 'today' | 'line') => renderToStaticMarkup(createElement(NewYearCard, { place, onNavigate: nothing }));

  test('it is the first thing in Today, and absent where the edition is off', () => {
    const today = () => renderToStaticMarkup(createElement(TodayView, { chartLoaded: false, onNavigate: nothing, onAsk: nothing } as never));
    noteNewYear({ ...status, gift: 'ready', hasReport: false, generationOn: false });
    expect(card('chat') + card('today') + card('line')).toBe('');
    expect(today()).not.toContain('ny-card');
    on();
    expect(today()).toMatch(/^<div class="view-stack z-page"><article class="ny-card lead"/);
    for (const place of ['chat', 'today'] as const) {
      const entry = card(place);
      expect(entry).toMatch(/class="ny-choices"><button type="button" class="ny-gold">[^<]+<\/button><button type="button" class="ny-enter"/);
      expect(entry.match(/<button /g)).toHaveLength(2);
    }
  });

  test('over an open conversation it is one line, hidden once closed on the same thing', () => {
    on();
    expect(card('line')).toMatch(/^<div class="ny-line"><button/);
    localStorage.setItem('zixi.newyear.line.v1', 'new');
    expect(card('line')).toBe('');
    expect(card('chat')).toContain('ny-card lead');
    localStorage.setItem('zixi.newyear.line.v1', 'an earlier report');
    expect(card('line')).toContain('ny-line');
  });
});

test('New Year prices are informational before eligibility and separate from the TaoChronos wallet', () => {
  for (const lang of ['zh', 'en'] as const) {
    const screen = readings({ lang, ask: null, available: 0 });
    expect(screen).toContain(lang === 'zh' ? '领取免费年报后可查看可购档位' : 'Get your free annual report to see available packs.');
    expect(screen).toContain(lang === 'zh' ? '免费领取一份年度报告' : 'one free annual report');
    const prices = screen.match(/<section class="ny-prices"[\s\S]*?<\/section>/)?.[0] ?? '';
    expect(prices.match(/<dd>/g)).toHaveLength(4);
    for (const [n, price] of [[1, '9.9'], [3, '19.9'], [5, '29.9'], [20, '99.9']] as const) {
      const label = lang === 'zh' ? n + ' 次' : n === 1 ? '1 reading' : n + ' readings';
      expect(prices).toContain(`<dt>${label}</dt><dd>¥${price}</dd>`);
    }
    expect(prices).not.toMatch(/<button|href=|<form|<input|TaoChronos|DIRECT_/);
  }
  expect(readings({ ask: null, unlimited: true })).not.toContain('ny-prices');
});

test('the castle opens straight on a playable board with an unconditional skip in both languages', () => {
  for (const lang of ['zh', 'en'] as const) {
    const screen = renderToStaticMarkup(createElement(CastleGame, { lang, onRead: () => {}, onExit: () => {} }));
    expect(screen.match(/data-cell="/g)).toHaveLength(36);
    expect(screen).toContain(lang === 'zh' ? '跳过游戏，直接解读' : 'Skip to outlook');
    expect(screen).toContain(lang === 'zh' ? '游戏不扣次数' : 'No credits used');
    expect(screen).not.toMatch(/DIRECT_|<form|<input|<a |支付宝|Alipay|💵|💰|🪙|\$/);
  }
});
