/**
 * The TaoChronos client: who is signed in, the relay pass, and one streamed answer. The network is replaced, so
 * these tests say what ZiXi sends and how it reads the answers, not that the real service agrees.
 */
import { beforeEach, describe, expect, test } from 'vitest';
import {
  MAX_CONTINUATIONS,
  MAX_OUTPUT_TOKENS,
  TAO_HOST,
  TAO_MODEL,
  TAO_RELAY,
  TaoError,
  getTaoAccount,
  loadTaoConfig,
  normalPassword,
  probeTao,
  relayPass,
  resetTao,
  setTaoFetch,
  streamTao,
  taoAccountsHere,
  taoApi,
  taoIsService,
  taoPasswordSignIn,
  taoSaid,
  taoSignOut,
  taoStartCode,
  turnstileSaid,
  turnstileWidget,
} from '../src/lib/taochronos.js';

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
  credentials: string | undefined;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

function network(answer: (call: Call) => Response | Promise<Response>): Call[] {
  const calls: Call[] = [];
  setTaoFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      method: init?.method ?? 'GET',
      headers: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>)),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      credentials: init?.credentials,
    };
    calls.push(call);
    return answer(call);
  }) as typeof fetch);
  return calls;
}

const ME = { user: 'usr_abc123', address: 'person@example.org', password: true, passkeys: 1 };
const sse = (...events: string[]) => new Response(events.map((e) => `data: ${e}\n\n`).join(''), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
const chunk = (content: string) => JSON.stringify({ choices: [{ delta: { content } }] });

async function collect(stream: AsyncGenerator<{ text?: string; reasoning?: string }>): Promise<string> {
  let out = '';
  for await (const delta of stream) out += delta.text ?? '';
  return out;
}

beforeEach(() => {
  resetTao();
  setTaoFetch(null);
});

describe('where accounts exist', () => {
  test('only on the site served with the account service, or a build made for one', () => {
    expect(TAO_HOST).toBe('zixi.impf.ai');
    expect(taoAccountsHere('zixi.impf.ai', 'https:', undefined)).toBe(true);
    expect(taoAccountsHere('psknlr.github.io', 'https:', undefined)).toBe(false);
    expect(taoAccountsHere('localhost', 'http:', undefined)).toBe(false);
    expect(taoAccountsHere('localhost', 'http:', '1')).toBe(true);
    expect(taoAccountsHere('zixi.impf.ai.evil.example', 'https:', undefined)).toBe(false);
    expect(taoAccountsHere('zixi.impf.ai', 'capacitor:', '1')).toBe(false);
    expect(taoAccountsHere('localhost', 'file:', '1')).toBe(false);
  });

  test('elsewhere the page does not even ask', async () => {
    const calls = network(() => json(200, ME));
    expect(await probeTao(0, false)).toBe('none');
    expect(calls).toEqual([]);
    expect(getTaoAccount()).toMatchObject({ state: 'none', me: null, trouble: false });
  });
});

describe('where the default service is the model', () => {
  test('on a copy served with the account service, signed in or not and even when the service does not answer', () => {
    for (const state of ['unknown', 'none', 'out', 'in'] as const) expect(taoIsService(state, true)).toBe(true);
  });

  test('not on a copy without it, where nobody can sign in', () => {
    expect(taoIsService('unknown', false)).toBe(false);
    expect(taoIsService('none', false)).toBe(false);
  });
});

describe('the human check', () => {
  test('a hostname missing from the widget is named as the site\'s set-up, not the visitor\'s mistake', () => {
    expect(turnstileSaid('110200', 'en')).toMatch(/not set up for this site yet \(Turnstile error 110200: this hostname is not on the widget's list\)\. Nobody can sign in here until the site's owner adds it\./);
    expect(turnstileSaid('110200', 'zh')).toMatch(/Turnstile 错误 110200:组件的主机名列表里没有本站/);
  });

  test('other set-up errors, a wrong clock, a blocked load and a failed challenge each get their own words', () => {
    expect(turnstileSaid('110100', 'en')).toMatch(/not set up correctly for this site \(Turnstile error 110100\)/);
    expect(turnstileSaid('400020', 'en')).toMatch(/not set up correctly/);
    expect(turnstileSaid('200100', 'en')).toMatch(/clock looks wrong/);
    expect(turnstileSaid('200500', 'en')).toMatch(/could not be loaded/);
    expect(turnstileSaid('300030', 'en')).toMatch(/could not be completed \(Turnstile error 300030\)\. Reload the page/);
    expect(turnstileSaid('', 'en')).toBe('The human check could not be completed. Reload the page; if it keeps failing, try another browser or network.');
    expect(turnstileSaid('600010', 'zh')).toContain('人机验证没有完成(Turnstile 错误 600010)');
  });

  test('where the account service asks for no check, the widget is a token of nothing with no problem', async () => {
    const widget = await turnstileWidget({} as HTMLElement, 'password', 'en');
    expect(widget.available).toBe(true);
    expect(widget.token()).toBe('');
    expect(widget.problem()).toBe('');
    widget.reset();
  });
});

describe('who is signed in', () => {
  test('a signed-in answer is recognised by its user id', async () => {
    const calls = network(() => json(200, ME));
    expect(await probeTao(0, true)).toBe('in');
    expect(getTaoAccount()).toMatchObject({ state: 'in', me: { address: 'person@example.org' } });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ url: '/auth/me', method: 'GET', credentials: 'same-origin' });
  });

  test("the account service's own 401 means signed out", async () => {
    network(() => json(401, { error: 'session' }));
    expect(await probeTao(0, true)).toBe('out');
    expect(getTaoAccount()).toMatchObject({ state: 'out', trouble: false });
  });

  test("an answer that is not the account service's (a host's 404 page) means no accounts here", async () => {
    network(() => new Response('<html>Not found</html>', { status: 404, headers: { 'Content-Type': 'text/html' } }));
    expect(await probeTao(0, true)).toBe('none');
  });

  test('a 200 that is not an account (a static page served for every path) is not mistaken for a sign-in', async () => {
    network(() => new Response('<!doctype html><title>ZiXi</title>', { status: 200, headers: { 'Content-Type': 'text/html' } }));
    expect(await probeTao(0, true)).toBe('none');
    expect(getTaoAccount().me).toBeNull();
  });

  test('a service that does not answer is asked three times, then treated as signed out with trouble noted', async () => {
    const calls = network(() => json(503, { error: 'unavailable' }));
    expect(await probeTao(0, true)).toBe('out');
    expect(calls).toHaveLength(3);
    expect(getTaoAccount()).toMatchObject({ state: 'out', trouble: true });
  });

  test('a network failure is status 0, not an exception', async () => {
    setTaoFetch((async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch);
    expect(await taoApi('GET', '/auth/me')).toEqual({ ok: false, status: 0, error: 'unavailable' });
  });

  test('two looks at once share one request', async () => {
    const calls = network(() => json(200, ME));
    const [a, b] = await Promise.all([probeTao(0, true), probeTao(0, true)]);
    expect([a, b]).toEqual(['in', 'in']);
    expect(calls).toHaveLength(1);
  });
});

describe('signing in and out', () => {
  test('a password is sent in compatibility form, with the human-check token, to this origin only', async () => {
    const calls = network(() => json(200, { ok: true }));
    expect(normalPassword('ｐａｓｓ１')).toBe('pass1');
    await taoPasswordSignIn('person@example.org', 'ｐａｓｓ１', 'turnstile-token');
    expect(calls[0]).toMatchObject({ url: '/auth/password/signin', method: 'POST', credentials: 'same-origin', body: { email: 'person@example.org', password: 'pass1', turnstile: 'turnstile-token' } });
    expect(calls[0]?.headers['Content-Type']).toBe('application/json');
  });

  test('an email code is asked for with the interface language', async () => {
    const calls = network(() => json(200, { flow: 'f1', resend: 1_800_000_000_000 }));
    const r = await taoStartCode('person@example.org', 'tok', 'zh');
    expect(calls[0]).toMatchObject({ url: '/auth/signin/start', body: { email: 'person@example.org', turnstile: 'tok', locale: 'zh' } });
    expect(r).toMatchObject({ ok: true, flow: 'f1' });
  });

  test('the sign-in settings are read; a failure means registration off and no human check', async () => {
    network(() => json(200, { registration: 'open', turnstile: '0xSITEKEY', password: { least: 12, most: 128 } }));
    expect(await loadTaoConfig()).toEqual({ registration: 'open', turnstile: '0xSITEKEY', password: { least: 12, most: 128 } });
    network(() => json(500, {}));
    expect(await loadTaoConfig()).toEqual({ registration: 'off', turnstile: null });
  });

  test('signing out forgets the person and the pass', async () => {
    let signedIn = true;
    const calls = network((call) => {
      if (call.url === '/auth/me') return signedIn ? json(200, ME) : json(401, { error: 'session' });
      if (call.url === '/auth/pass') return json(200, { pass: 'pass-1', seconds: 600 });
      if (call.url === '/auth/signout') {
        signedIn = false;
        return json(200, { ok: true });
      }
      return json(404, {});
    });
    await probeTao(0, true);
    expect(await relayPass()).toBe('pass-1');
    await taoSignOut();
    expect(getTaoAccount()).toMatchObject({ state: 'out', me: null });
    expect(await relayPass()).toBeNull();
    expect(calls.filter((c) => c.url === '/auth/pass')).toHaveLength(1);
  });

  test('refusals are explained in the interface language, with tries left or a wait where given', () => {
    expect(taoSaid({ ok: false, status: 401, error: 'password', left: 2 }, 'en')).toBe('The email or password is not right. 2 more tries left.');
    expect(taoSaid({ ok: false, status: 401, error: 'code', left: 1 }, 'en')).toMatch(/1 more try left\./);
    expect(taoSaid({ ok: false, status: 429, error: 'network', retry: 130 }, 'zh')).toBe('这个网络的请求太频繁,请稍后再试。 请 3 分钟后再试。');
    expect(taoSaid({ ok: false, status: 403, error: 'origin' }, 'en')).toMatch(/not yet allowed to use TaoChronos accounts/);
    expect(taoSaid({ ok: false, status: 0 }, 'en')).toMatch(/unavailable for the moment/);
    expect(taoSaid({ ok: false, status: 418 }, 'en')).toBe('Something went wrong (HTTP 418).');
  });
});

describe('the relay pass', () => {
  test('no pass is asked for while signed out', async () => {
    const calls = network(() => json(401, { error: 'session' }));
    await probeTao(0, true);
    calls.length = 0;
    expect(await relayPass()).toBeNull();
    expect(calls).toEqual([]);
  });

  test('a pass is reused until shortly before it ends, and concurrent requests share one call', async () => {
    const calls = network((call) => (call.url === '/auth/me' ? json(200, ME) : json(200, { pass: `pass-${calls.length}`, seconds: 600 })));
    await probeTao(0, true);
    const [a, b] = await Promise.all([relayPass(), relayPass()]);
    expect(a).toBe(b);
    expect(await relayPass()).toBe(a);
    expect(calls.filter((c) => c.url === '/auth/pass')).toHaveLength(1);
    expect(calls.find((c) => c.url === '/auth/pass')).toMatchObject({ method: 'POST', credentials: 'same-origin', body: {} });
  });

  test('a 401 when asking for the pass means the sign-in ended', async () => {
    network((call) => (call.url === '/auth/me' ? json(200, ME) : json(401, { error: 'session' })));
    await probeTao(0, true);
    expect(await relayPass()).toBeNull();
    expect(getTaoAccount().state).toBe('out');
  });
});

describe('one streamed answer', () => {
  const signedIn = (relay: (call: Call) => Response) =>
    network((call) => {
      if (call.url === '/auth/me') return json(200, ME);
      if (call.url === '/auth/pass') return json(200, { pass: 'the-pass', seconds: 600 });
      return relay(call);
    });

  test('the request is the plain chat call: the pass, a turn id, the model and the messages, and nothing else', async () => {
    const calls = signedIn(() => sse(chunk('Hel'), chunk('lo'), '[DONE]'));
    await probeTao(0, true);
    const messages = [{ role: 'system' as const, content: 'rules' }, { role: 'user' as const, content: 'hi' }];
    expect(await collect(streamTao(messages))).toBe('Hello');

    const relay = calls.find((c) => c.url.startsWith(TAO_RELAY))!;
    expect(relay.url).toBe('https://chat-api.impf.ai/v1/chat/completions');
    expect(relay.method).toBe('POST');
    expect(relay.headers['X-Tao-Account']).toBe('the-pass');
    expect(relay.headers['X-Tao-Turn']).toMatch(/^[0-9a-f-]{36}$|^t-/);
    expect(Object.keys(relay.headers).sort()).toEqual(['Accept', 'Content-Type', 'X-Tao-Account', 'X-Tao-Turn']);
    expect(relay.credentials).toBeUndefined(); // the session cookie never goes to the relay
    expect(Object.keys(relay.body as object).sort()).toEqual(['max_completion_tokens', 'messages', 'model', 'stream', 'stream_options']);
    expect(relay.body).toMatchObject({ model: TAO_MODEL, stream: true, messages });
  });

  test('ZiXi calls only the chat endpoint: no logs, feedback or activity are sent to TaoChronos', async () => {
    const calls = signedIn(() => sse(chunk('ok'), '[DONE]'));
    await probeTao(0, true);
    await collect(streamTao([{ role: 'user', content: 'hi' }]));
    const relayPaths = calls.filter((c) => c.url.startsWith('https://')).map((c) => new URL(c.url).pathname);
    expect(relayPaths).toEqual(['/v1/chat/completions']);
    expect(calls.map((c) => c.url).filter((u) => /logs|feedback|activity/.test(u))).toEqual([]);
  });

  test('a new turn id is used for every answer', async () => {
    const calls = signedIn(() => sse(chunk('ok'), '[DONE]'));
    await probeTao(0, true);
    await collect(streamTao([{ role: 'user', content: 'one' }]));
    await collect(streamTao([{ role: 'user', content: 'two' }]));
    const turns = calls.filter((c) => c.url.startsWith(TAO_RELAY)).map((c) => c.headers['X-Tao-Turn']);
    expect(turns).toHaveLength(2);
    expect(turns[0]).not.toBe(turns[1]);
  });

  test('reasoning inside <think> tags is separated from the answer', async () => {
    signedIn(() => sse(chunk('<think>weighing options</think>'), chunk('Laksa, less gravy.'), '[DONE]'));
    await probeTao(0, true);
    const deltas: { text?: string; reasoning?: string }[] = [];
    for await (const d of streamTao([{ role: 'user', content: 'lunch?' }])) deltas.push(d);
    expect(deltas.map((d) => d.text ?? '').join('')).toBe('Laksa, less gravy.');
    expect(deltas.map((d) => d.reasoning ?? '').join('')).toBe('weighing options');
  });

  test('without a sign-in nothing is sent to the relay', async () => {
    const calls = network(() => json(401, { error: 'session' }));
    await probeTao(0, true);
    await expect(collect(streamTao([{ role: 'user', content: 'hi' }]))).rejects.toMatchObject({ name: 'TaoError', kind: 'sign_in' });
    expect(calls.some((c) => c.url.startsWith(TAO_RELAY))).toBe(false);
  });

  test('the usage limit is reported with how long to wait', async () => {
    signedIn(() => json(429, { error: { message: 'slow down', type: 'rate_limit' } }, { 'Retry-After': '120' }));
    await probeTao(0, true);
    const error = await collect(streamTao([{ role: 'user', content: 'hi' }], undefined, 'en')).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TaoError);
    expect((error as TaoError).kind).toBe('rate_limit');
    expect((error as TaoError).message).toBe("TaoChronos's usage limit was reached; try again in about 2 min.");
  });

  test('an ended sign-in, a refusal and an outage are told apart', async () => {
    signedIn(() => json(401, { error: { message: 'pass expired', type: 'sign_in' } }));
    await probeTao(0, true);
    await expect(collect(streamTao([{ role: 'user', content: 'hi' }]))).rejects.toMatchObject({ kind: 'sign_in' });

    resetTao();
    signedIn(() => json(400, { error: { message: 'messages too long', type: 'invalid_request' } }));
    await probeTao(0, true);
    await expect(collect(streamTao([{ role: 'user', content: 'hi' }]))).rejects.toMatchObject({ kind: 'refused', message: 'TaoChronos answered 400: messages too long.' });

    resetTao();
    signedIn(() => json(502, { error: { message: 'upstream', type: 'upstream' } }));
    await probeTao(0, true);
    await expect(collect(streamTao([{ role: 'user', content: 'hi' }], undefined, 'zh'))).rejects.toMatchObject({ kind: 'unavailable', message: 'TaoChronos 返回 502:upstream。' });
  });

  test('an unreachable relay is an outage; a cancelled request stays a cancellation', async () => {
    signedIn(() => {
      throw new TypeError('fetch failed');
    });
    await probeTao(0, true);
    await expect(collect(streamTao([{ role: 'user', content: 'hi' }]))).rejects.toMatchObject({ kind: 'unavailable' });

    resetTao();
    signedIn(() => {
      throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    });
    await probeTao(0, true);
    await expect(collect(streamTao([{ role: 'user', content: 'hi' }]))).rejects.toMatchObject({ name: 'AbortError' });
  });

  test('an error reported inside the stream stops the answer', async () => {
    signedIn(() => sse(chunk('Partial'), JSON.stringify({ error: { message: 'model overloaded' } })));
    await probeTao(0, true);
    await expect(collect(streamTao([{ role: 'user', content: 'hi' }]))).rejects.toMatchObject({ kind: 'unavailable', message: 'model overloaded' });
  });

  test('heartbeat lines and a stream without [DONE] are handled', async () => {
    signedIn(() => new Response(`: keep-alive\n\ndata: ${chunk('A')}\r\n\r\ndata: not json\n\ndata: ${chunk('B')}\n\n`, { status: 200 }));
    await probeTao(0, true);
    expect(await collect(streamTao([{ role: 'user', content: 'hi' }]))).toBe('AB');
  });
});

describe('a reply that is all thinking, or cut short', () => {
  const signedIn = (relay: (call: Call, n: number) => Response) => {
    let n = 0;
    return network((call) => {
      if (call.url === '/auth/me') return json(200, ME);
      if (call.url === '/auth/pass') return json(200, { pass: 'the-pass', seconds: 600 });
      return relay(call, n++);
    });
  };
  const thought = (text: string) => JSON.stringify({ choices: [{ index: 0, delta: { reasoning_details: [{ type: 'reasoning.text', index: 0, text }] } }] });
  const finish = (reason: string) => JSON.stringify({ choices: [{ index: 0, finish_reason: reason, delta: {} }], usage: { prompt_tokens: 9, completion_tokens: 9 } });
  const relayCalls = (calls: Call[]) => calls.filter((c) => c.url.startsWith(TAO_RELAY));
  const all = async (stream: AsyncIterable<{ text?: string; reasoning?: string; notice?: string }>) => {
    const got = { text: '', reasoning: '', notices: [] as string[] };
    for await (const d of stream) {
      got.text += d.text ?? '';
      got.reasoning += d.reasoning ?? '';
      if (d.notice) got.notices.push(d.notice);
    }
    return got;
  };
  /** the same, for a stream that ends with an error: what it wrote first, and the error */
  const untilError = async (stream: AsyncIterable<{ text?: string; reasoning?: string; notice?: string }>) => {
    const got = { text: '', error: null as unknown };
    try {
      for await (const d of stream) got.text += d.text ?? '';
    } catch (error) {
      got.error = error;
    }
    return got;
  };
  const QUESTION = [{ role: 'system' as const, content: 'rules' }, { role: 'user' as const, content: '我的事业运如何?' }];

  test('the reply may be as long as the relay allows: the model\'s thinking counts against the same limit', async () => {
    const calls = signedIn(() => sse(chunk('ok'), finish('stop'), '[DONE]'));
    await probeTao(0, true);
    await collect(streamTao(QUESTION));
    expect(MAX_OUTPUT_TOKENS).toBe(32768);
    expect((relayCalls(calls)[0]!.body as { max_completion_tokens: number }).max_completion_tokens).toBe(MAX_OUTPUT_TOKENS);
    expect(relayCalls(calls)[0]!.body).not.toHaveProperty('thinking');
  });

  test('a reply that spent its output on thinking is asked again with the least thinking, and the answer arrives', async () => {
    const calls = signedIn((_call, n) => (n === 0 ? sse(thought('先看命宫'), thought('先看命宫,再看三方'), finish('length'), '[DONE]') : sse(chunk('事业宜稳中求进。'), finish('stop'), '[DONE]')));
    await probeTao(0, true);
    const got = await all(streamTao(QUESTION, undefined, 'en'));
    expect(got.text).toBe('事业宜稳中求进。');
    expect(got.reasoning).toBe('先看命宫,再看三方');
    expect(got.notices).toEqual(['The model spent this reply on thinking. Asking again for the answer…']);

    const [first, second] = relayCalls(calls);
    expect(relayCalls(calls)).toHaveLength(2);
    expect(first!.body).not.toHaveProperty('thinking');
    expect(second!.body).toMatchObject({ thinking: { type: 'disabled' }, messages: QUESTION, max_completion_tokens: MAX_OUTPUT_TOKENS });
    // one question for the relay's counts: both requests carry the same turn name
    expect(second!.headers['X-Tao-Turn']).toBe(first!.headers['X-Tao-Turn']);
  });

  test('a reply that simply stops after thinking is asked again too', async () => {
    const calls = signedIn((_call, n) => (n === 0 ? sse(thought('想'), finish('stop'), '[DONE]') : sse(chunk('答。'), finish('stop'), '[DONE]')));
    await probeTao(0, true);
    expect((await all(streamTao(QUESTION, undefined, 'zh'))).text).toBe('答。');
    expect(relayCalls(calls)).toHaveLength(2);
  });

  test('still no answer: the turn ends with an error that says why, never as an empty answer', async () => {
    const calls = signedIn(() => sse(thought('想了又想'), finish('length'), '[DONE]'));
    await probeTao(0, true);
    const error = await all(streamTao(QUESTION, undefined, 'en')).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TaoError);
    expect((error as TaoError).kind).toBe('empty');
    expect((error as TaoError).message).toMatch(/used up its whole reply on thinking and wrote no answer/);
    expect(relayCalls(calls)).toHaveLength(2); // asked twice, not for ever

    resetTao();
    signedIn(() => sse(thought('想了又想'), finish('length'), '[DONE]'));
    await probeTao(0, true);
    await expect(all(streamTao(QUESTION, undefined, 'zh'))).rejects.toMatchObject({ kind: 'empty', message: expect.stringMatching(/都用在了思考上/) });
  });

  test('an answer the content filter withheld is not asked again', async () => {
    const calls = signedIn(() => sse(thought('想'), finish('content_filter'), '[DONE]'));
    await probeTao(0, true);
    await expect(all(streamTao(QUESTION, undefined, 'en'))).rejects.toMatchObject({ kind: 'empty', message: expect.stringMatching(/content filter/) });
    expect(relayCalls(calls)).toHaveLength(1);
  });

  test('an answer cut at the output limit is written on from where it stopped', async () => {
    const calls = signedIn((_call, n) => (n === 0 ? sse(chunk('第一段。'), finish('length'), '[DONE]') : n === 1 ? sse(chunk('第二段。'), finish('length'), '[DONE]') : sse(chunk('第三段。'), finish('stop'), '[DONE]')));
    await probeTao(0, true);
    const got = await all(streamTao(QUESTION, undefined, 'zh'));
    expect(got.text).toBe('第一段。第二段。第三段。');
    expect(got.notices).toEqual([]);
    const sent = relayCalls(calls).map((c) => (c.body as { messages: { role: string; content: string }[] }).messages);
    expect(sent).toHaveLength(3);
    expect(sent[0]).toEqual(QUESTION);
    expect(sent[1]!.slice(0, 2)).toEqual(QUESTION);
    expect(sent[1]![2]).toEqual({ role: 'assistant', content: '第一段。' });
    expect(sent[1]![3]).toMatchObject({ role: 'user', content: expect.stringMatching(/从截断处接着写下去/) });
    expect(sent[2]![2]).toEqual({ role: 'assistant', content: '第一段。第二段。' });
    expect(new Set(relayCalls(calls).map((c) => c.headers['X-Tao-Turn'])).size).toBe(1);
  });

  test('writing on has a limit: what is written stands, and the answer is said to be unfinished', async () => {
    const calls = signedIn((_call, n) => sse(chunk(`第${n + 1}段。`), finish('length'), '[DONE]'));
    await probeTao(0, true);
    const got = await untilError(streamTao(QUESTION, undefined, 'en'));
    expect(relayCalls(calls)).toHaveLength(1 + MAX_CONTINUATIONS);
    expect(got.text).toBe('第1段。第2段。第3段。');
    // an error after text: the chat keeps the text, marks the turn unfinished and offers Continue
    expect(got.error).toMatchObject({ kind: 'cut', message: expect.stringMatching(/reached the output limit before it was finished/) });
  });

  test('a continuation that brings nothing leaves the answer as it was, marked unfinished', async () => {
    const calls = signedIn((_call, n) => (n === 0 ? sse(chunk('已经写下的回答'), finish('length'), '[DONE]') : sse(thought('想'), finish('length'), '[DONE]')));
    await probeTao(0, true);
    const got = await untilError(streamTao(QUESTION, undefined, 'zh'));
    expect(got.text).toBe('已经写下的回答');
    expect(got.error).toMatchObject({ kind: 'cut', message: expect.stringMatching(/达到了输出上限/) });
    // the write-on that was all thinking is asked once more without it, and then it ends
    expect(relayCalls(calls)).toHaveLength(3);
    expect(relayCalls(calls)[2]!.body).toMatchObject({ thinking: { type: 'disabled' } });
  });

  test('thinking and answer that arrive as everything so far are not shown twice', async () => {
    const thinking = '先看命宫主星,再看三方四正,最后看大限流年。';
    const answer = '命宫紫微坐守,事业宜稳中求进。';
    signedIn(() => sse(...[5, 12, thinking.length].map((cut) => thought(thinking.slice(0, cut))), ...[4, 10, answer.length].map((cut) => chunk(answer.slice(0, cut))), finish('stop'), '[DONE]'));
    await probeTao(0, true);
    const got = await all(streamTao(QUESTION));
    expect(got.reasoning).toBe(thinking);
    expect(got.text).toBe(answer);
  });

  test('a stream that breaks off before any answer is an outage, not an empty answer', async () => {
    signedIn(() => new Response(`data: ${thought('想到一半')}\n\n`, { status: 200 }));
    await probeTao(0, true);
    await expect(all(streamTao(QUESTION, undefined, 'en'))).rejects.toMatchObject({ kind: 'unavailable', message: 'The reply broke off before the answer began. Please try again.' });
  });
});
