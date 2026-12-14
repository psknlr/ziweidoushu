/**
 * Everyday questions asked from the phone (src/lib/direct-model.ts): which questions the phone answers, how the
 * provider is asked of the site and kept, and what happens when the provider refuses its key or cannot be reached.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { route } from '../src/lib/agents.js';
import { historyFor, type Conversation } from '../src/lib/chat-store.js';
import {
  DIRECT_MARK,
  SET_ASIDE_MS,
  answeredByPhone,
  directLabel,
  directNow,
  forgetDirect,
  isDirectLabel,
  loadDirect,
  setDirectClock,
  setDirectFetch,
  streamPhone,
  type DirectGrant,
} from '../src/lib/direct-model.js';

const ANN = 'usr_00000000000000000000000ann';
const BEN = 'usr_00000000000000000000000ben';
const GRANT: DirectGrant = { base: 'https://api.minimax.io/v1', model: 'MiniMax-M3', label: 'MiniMax-M3', key: 'sk-one' };

/** The site's answer to GET /api/direct, remembering what it was asked. */
function site(answers: (Response | Error)[]) {
  const asked: { url: string; init?: RequestInit }[] = [];
  setDirectFetch(async (url, init) => {
    asked.push({ url, init });
    const next = answers.shift();
    if (!next) throw new Error('no more answers');
    if (next instanceof Error) throw next;
    return next;
  });
  return asked;
}

/** The provider: an OpenAI-compatible stream of `words`, or a refusal. */
function provider(replies: (string[] | number)[]) {
  const calls: { url: string; auth: string | null; body: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, auth: new Headers(init.headers).get('authorization'), body: JSON.parse(String(init.body)) });
    const reply = replies.shift();
    if (typeof reply === 'number') return new Response('{"error":"no"}', { status: reply });
    const events = (reply ?? []).map((w) => `data: ${JSON.stringify({ choices: [{ delta: { content: w } }] })}\n\n`).join('') + 'data: [DONE]\n\n';
    return new Response(events, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  });
  return calls;
}

async function read(gen: AsyncGenerator<{ text?: string }>): Promise<string> {
  let text = '';
  for await (const d of gen) text += d.text ?? '';
  return text;
}

let clock = 1_000_000;
beforeEach(() => {
  clock = 1_000_000;
  setDirectClock(() => clock);
  forgetDirect();
});
afterEach(() => {
  setDirectFetch(null);
  setDirectClock(null);
  vi.unstubAllGlobals();
  forgetDirect();
});

describe('which questions the phone answers', () => {
  const phone = (question: string, personal = false) => answeredByPhone(route(question), personal, question);

  test('everyday ones: life and planning, a Tarot spread, a general food question', () => {
    expect(phone('最近工作压力很大,晚上睡不好,怎么调整作息?')).toBe(true);
    expect(phone('I keep procrastinating on my thesis.')).toBe(true);
    expect(phone('Will I get better at public speaking?')).toBe(true);
    // the card's own words (心痛) are the Tarot engine's, not the person's
    expect(phone('我在想要不要换工作。\n1. 现状：宝剑三（正位）。关键词：心痛、失望。心痛与失望。')).toBe(true);
    expect(phone('早餐吃什么比较健康?')).toBe(true);
  });

  test('Tao-R1 keeps the person’s own nutrition plan, charts, medical questions and anything about self-harm', () => {
    expect(phone('早餐吃什么比较健康?', true)).toBe(false);
    expect(phone('紫微斗数里的命宫是什么意思?')).toBe(false);
    expect(phone('我有糖尿病,早餐怎么吃?')).toBe(false);
    expect(phone('我不想活了')).toBe(false);
    expect(phone('我的八字适合吃什么?')).toBe(false);
  });

  test('and health or distress the router does not mark: the body, being unwell, care, despair', () => {
    for (const question of [
      '最近总是胸口疼,要不要去医院?',
      '感冒了晚上怎么睡得好一点?',
      '头晕乏力是怎么回事',
      '活着没意思,每天都很累',
      '我是不是有焦虑症',
      'My knee hurts after running, what should I do?',
      'I have a bad headache every afternoon.',
      'I feel hopeless about everything.',
      'Should I see a doctor about this?',
      '我在想要不要换工作,最近压力大到胃痛。\n1. 现状：星星（正位）。关键词：希望。希望。',
    ]) expect(phone(question), question).toBe(false);
  });

  test('a phone answer is shown under the model’s name, marked', () => {
    expect(directLabel(GRANT)).toBe(`MiniMax-M3${DIRECT_MARK}`);
    expect(isDirectLabel(directLabel(GRANT))).toBe(true);
    expect(isDirectLabel('TaoChronos · Tao-R1')).toBe(false);
    expect(isDirectLabel(undefined)).toBe(false);
  });
});

describe('the provider, asked of the site', () => {
  test('asked once for the signed-in person, from the site itself, and kept', async () => {
    const asked = site([Response.json(GRANT)]);
    expect(await loadDirect(ANN, false, true)).toEqual(GRANT);
    expect(await loadDirect(ANN, false, true)).toEqual(GRANT);
    expect(asked).toHaveLength(1);
    expect(asked[0]!.url).toBe('/api/direct');
    expect(new Headers(asked[0]!.init?.headers).get('X-Zixi-User')).toBe(ANN);
    expect(asked[0]!.init?.credentials).toBe('same-origin');
    expect(directNow()).toEqual(GRANT);
  });

  test('never asked outside the installed app', async () => {
    const asked = site([Response.json(GRANT)]);
    expect(await loadDirect(ANN, false, false)).toBeNull();
    expect(asked).toHaveLength(0);
    expect(directNow()).toBeNull();
  });

  test('a refusal, the site out of reach, or an answer that is not a provider: none, and Tao-R1 answers', async () => {
    for (const answer of [
      Response.json({ error: 'direct_off' }, { status: 404 }),
      new TypeError('Failed to fetch'),
      Response.json({ ...GRANT, base: 'http://api.minimax.io/v1' }),
      Response.json({ ...GRANT, key: '' }),
      new Response('not json'),
    ]) {
      forgetDirect();
      site([answer]);
      expect(await loadDirect(ANN, false, true)).toBeNull();
      expect(directNow()).toBeNull();
    }
  });

  test('signing out forgets it, and an answer that arrives after is not kept', async () => {
    let release!: (r: Response) => void;
    setDirectFetch(() => new Promise<Response>((resolve) => (release = resolve)));
    const pending = loadDirect(ANN, false, true);
    forgetDirect();
    release(Response.json(GRANT));
    await pending;
    expect(directNow()).toBeNull();
    // another person signs in: their own asking
    const asked = site([Response.json({ ...GRANT, key: 'sk-ben' })]);
    expect((await loadDirect(BEN, false, true))?.key).toBe('sk-ben');
    expect(asked).toHaveLength(1);
  });
});

describe('an answer from the phone', () => {
  const messages = [
    { role: 'system' as const, content: 'You are ZiXi.' },
    { role: 'user' as const, content: '早餐吃什么?' },
  ];

  test('streams from the provider with the key, the model and the messages as built in the page', async () => {
    site([Response.json(GRANT)]);
    await loadDirect(ANN, false, true);
    const calls = provider([['燕麦', '和鸡蛋。']]);
    expect(await read(streamPhone(messages, undefined, 'zh'))).toBe('燕麦和鸡蛋。');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://api.minimax.io/v1/chat/completions');
    expect(calls[0]!.auth).toBe('Bearer sk-one');
    expect(calls[0]!.body).toMatchObject({ model: 'MiniMax-M3', messages, stream: true });
  });

  test('a key the provider refuses is asked for again once, and the question asked again with the new one', async () => {
    site([Response.json(GRANT), Response.json({ ...GRANT, key: 'sk-two' })]);
    await loadDirect(ANN, false, true);
    const calls = provider([401, ['好的。']]);
    expect(await read(streamPhone(messages, undefined, 'zh'))).toBe('好的。');
    expect(calls.map((c) => c.auth)).toEqual(['Bearer sk-one', 'Bearer sk-two']);
    expect(directNow()?.key).toBe('sk-two');
  });

  test('a key refused twice: an error, and Tao-R1 answers for a while', async () => {
    site([Response.json(GRANT), Response.json(GRANT)]);
    await loadDirect(ANN, false, true);
    provider([403, 403]);
    await expect(read(streamPhone(messages, undefined, 'zh'))).rejects.toThrow(/重试/);
    expect(directNow()).toBeNull();
  });

  test('the provider down: an error that says Retry goes to Tao-R1, and the phone is set aside for a while', async () => {
    site([Response.json(GRANT)]);
    await loadDirect(ANN, false, true);
    provider([503]);
    await expect(read(streamPhone(messages, undefined, 'en'))).rejects.toThrow(/Retry to have Tao-R1 answer/);
    expect(directNow()).toBeNull();
    clock += SET_ASIDE_MS;
    expect(directNow()).toEqual(GRANT);
  });

  test('stopping is not a failure: the phone stays', async () => {
    site([Response.json(GRANT)]);
    await loadDirect(ANN, false, true);
    vi.stubGlobal('fetch', async () => {
      throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    });
    await expect(read(streamPhone(messages, undefined, 'zh'))).rejects.toMatchObject({ name: 'AbortError' });
    expect(directNow()).toEqual(GRANT);
  });
});

describe('one conversation, two models', () => {
  const at = '2026-12-14T00:00:00.000Z';
  const conv = {
    id: 'c',
    chartHash: 'zixi:core',
    title: '',
    createdAt: at,
    updatedAt: at,
    turns: [
      { role: 'user', content: '睡不好怎么办?', at },
      { role: 'assistant', content: '先固定起床时间。', at, label: directLabel(GRANT) },
      { role: 'user', content: '我的营养目标是多少?', at },
      { role: 'assistant', content: '每天约 1800 千卡。', at, label: 'TaoChronos · Tao-R1' },
      { role: 'user', content: '那晚饭呢?', at },
      { role: 'assistant', content: '', at, label: 'TaoChronos · Tao-R1', error: '中断' },
    ],
  } as unknown as Conversation;

  test('each model sees every answer of the conversation, whoever gave it', () => {
    expect(historyFor(conv, null)).toEqual([
      { role: 'user', content: '睡不好怎么办?' },
      { role: 'assistant', content: '先固定起床时间。' },
      { role: 'user', content: '我的营养目标是多少?' },
      { role: 'assistant', content: '每天约 1800 千卡。' },
    ]);
  });

  test('two answers to one question (a comparison handed over): the later one stands for it', () => {
    const two = { ...conv, turns: [conv.turns[0], conv.turns[1], { ...conv.turns[3], content: '早点睡。' }] } as Conversation;
    expect(historyFor(two, null)).toEqual([
      { role: 'user', content: '睡不好怎么办?' },
      { role: 'assistant', content: '早点睡。' },
    ]);
  });

  test('by name, as before: only that model’s own answers', () => {
    expect(historyFor(conv, 'TaoChronos · Tao-R1').filter((m) => m.role === 'assistant')).toEqual([{ role: 'assistant', content: '每天约 1800 千卡。' }]);
  });
});
