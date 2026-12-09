/**
 * The zixi.impf.ai Worker (cloud/zixi/src/worker.ts), called through its fetch handler with stand-in bindings:
 * which paths and methods reach the console, what travels to it and what comes back, and that everything else is
 * left to the static files.
 */
import { describe, expect, test } from 'vitest';
import worker, { type Env, type Fetcher } from '../src/worker.js';

const SITE = 'https://zixi.impf.ai';

/** A binding that remembers the requests it was given and answers each with `reply`. */
function binding(reply: (request: Request) => Response | Promise<Response> = () => new Response('{}', { status: 200 })) {
  const seen: Request[] = [];
  const fetcher: Fetcher = {
    async fetch(request) {
      seen.push(request);
      return reply(request);
    },
  };
  return { fetcher, seen };
}

/** The Worker's two bindings, the console answering with `reply`. */
function site(reply?: (request: Request) => Response | Promise<Response>) {
  const assets = binding(() => new Response('a file', { status: 200, headers: { 'Content-Type': 'text/plain' } }));
  const console_ = binding(reply);
  const env: Env = { ASSETS: assets.fetcher, CONSOLE: console_.fetcher };
  return { env, assets: assets.seen, console: console_.seen };
}

function only<T>(list: T[]): T {
  expect(list).toHaveLength(1);
  return list[0] as T;
}

/** The names of the headers present (Set-Cookie is listed once per cookie: here once). */
const names = (headers: Headers): string[] => [...new Set(headers.keys())].sort();

describe('which requests reach the console', () => {
  test.each(['/auth/me', '/auth/config', '/auth/passkey/options', '/auth/flow/verify', '/account', '/account/password', '/account/sessions/end-others'])(
    '%s is passed on',
    async (path) => {
      const s = site();
      const res = await worker.fetch(new Request(SITE + path), s.env);
      expect(res.status).toBe(200);
      expect(only(s.console).url).toBe(SITE + path);
      expect(s.assets).toHaveLength(0);
    },
  );

  test.each(['GET', 'POST'])('%s /auth/pass is not: the relay’s pass is the Worker’s to ask for (every question is counted)', async (method) => {
    const s = site();
    const res = await worker.fetch(new Request(SITE + '/auth/pass', { method, headers: { Cookie: `__Host-tcs=${'a'.repeat(43)}` }, ...(method === 'POST' ? { body: '{}' } : {}) }), s.env);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_here' });
    expect(s.console).toHaveLength(0);
    expect(s.assets).toHaveLength(0);
  });

  test.each([
    '/',
    '/authx',
    '/accounts',
    '/console/keys',
    '/console/admin/users',
    '/auth',
    '/auth/',
    '/auth/../x', // the URL itself resolves the dots: /x
    '/auth/../console/keys',
    '/auth/x/../../console/keys',
    '/auth/%2e%2e/console/keys',
    '/auth/..%2Fconsole%2Fkeys', // not resolved by the URL, and not a console path either
    '/auth/Me',
    '/auth/me.json',
    '/auth/1',
    '/auth/me%20',
    '/account/',
    '/account/../console/keys',
    `/auth/${'a'.repeat(62)}`,
    '//auth/me',
  ])('%s is not', async (path) => {
    const s = site();
    const request = new Request(SITE + path);
    const res = await worker.fetch(request, s.env);
    expect(s.console).toHaveLength(0);
    expect(only(s.assets)).toBe(request); // the static files answer, with the request as it came
    expect(await res.text()).toBe('a file');
  });

  test('/api/… is the Worker’s own (a person’s conversation history: history.test.ts), never the console’s nor a file', async () => {
    const s = site();
    const res = await worker.fetch(new Request(`${SITE}/api/x`), s.env);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
    expect(s.console).toHaveLength(0);
    expect(s.assets).toHaveLength(0);
  });

  test('/index.html is answered with the entry page itself: the file at /, asked with the same headers', async () => {
    const s = site();
    const res = await worker.fetch(new Request(`${SITE}/index.html`, { headers: { 'If-None-Match': '"abc"', Accept: 'text/html' }, cache: 'reload' }), s.env);
    expect(res.status).toBe(200);
    expect(res.redirected).toBe(false);
    expect(await res.text()).toBe('a file');
    const asked = only(s.assets);
    expect(asked.url).toBe(`${SITE}/`);
    expect(asked.method).toBe('GET');
    expect(asked.headers.get('If-None-Match')).toBe('"abc"');
    expect(asked.headers.get('Accept')).toBe('text/html');
    expect(s.console).toHaveLength(0);

    const q = site();
    await worker.fetch(new Request(`${SITE}/index.html?view=agent`), q.env);
    expect(only(q.assets).url).toBe(`${SITE}/?view=agent`);

    // only that one name: a deeper index.html is left to the static files as asked
    const deeper = site();
    const request = new Request(`${SITE}/auth/index.html`);
    await worker.fetch(request, deeper.env);
    expect(only(deeper.assets)).toBe(request);
  });

  test('the query travels with the path, under this origin', async () => {
    const s = site();
    await worker.fetch(new Request(`${SITE}/auth/me?x=1&y=%2F`), s.env);
    expect(only(s.console).url).toBe(`${SITE}/auth/me?x=1&y=%2F`);
  });

  test.each(['PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'])('%s is refused before the console is asked', async (method) => {
    const s = site();
    const res = await worker.fetch(new Request(`${SITE}/auth/me`, { method }), s.env);
    expect(res.status).toBe(405);
    if (method !== 'HEAD') expect(await res.json()).toEqual({ error: 'method' });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(s.console).toHaveLength(0);
    expect(s.assets).toHaveLength(0);
  });
});

describe('what travels to the console', () => {
  test('the listed headers and the two account cookies, nothing else', async () => {
    const s = site();
    const request = new Request(`${SITE}/auth/password/signin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Origin: SITE,
        'Sec-Fetch-Site': 'same-origin',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Dest': 'empty',
        'User-Agent': 'Mozilla/5.0 (test)',
        'Accept-Language': 'zh-CN,zh;q=0.9',
        'CF-Connecting-IP': '203.0.113.7',
        'CF-IPCountry': 'SG',
        // none of these may leave
        Authorization: 'Bearer model-key',
        Cookie: 'theme=dark; __Host-tcs=session-token; other=1; __Host-tcb=binding-token; __Host-tcv=visitor; x__Host-tcs=fake',
        Referer: `${SITE}/?view=agent`,
        'X-Forwarded-For': '198.51.100.1',
        'X-Tao-Account': 'tp1.pass',
        'X-Api-Key': 'another-key',
      },
      body: '{"email":"a@example.org"}',
    });
    // (the request does carry them: this runtime drops no header a browser would forbid a script to set)
    expect(request.headers.get('Authorization')).toBe('Bearer model-key');
    expect(request.headers.get('Cookie')).toContain('other=1');
    await worker.fetch(request, s.env);
    const sent = only(s.console);
    expect(sent.method).toBe('POST');
    expect(names(sent.headers)).toEqual(
      ['accept', 'accept-language', 'cf-connecting-ip', 'cf-ipcountry', 'content-type', 'cookie', 'origin', 'sec-fetch-dest', 'sec-fetch-mode', 'sec-fetch-site', 'user-agent'].sort(),
    );
    expect(sent.headers.get('Cookie')).toBe('__Host-tcs=session-token; __Host-tcb=binding-token');
    expect(sent.headers.get('Authorization')).toBeNull();
    expect(sent.headers.get('Origin')).toBe(SITE);
    expect(sent.headers.get('CF-Connecting-IP')).toBe('203.0.113.7');
    expect(await sent.text()).toBe('{"email":"a@example.org"}');
  });

  test('no Cookie header at all when the browser has no account cookie', async () => {
    const s = site();
    await worker.fetch(new Request(`${SITE}/auth/me`, { headers: { Cookie: 'theme=dark; sid=1', Authorization: 'Bearer k' } }), s.env);
    expect(names(only(s.console).headers)).toEqual([]);
    const t = site();
    await worker.fetch(new Request(`${SITE}/auth/me`), t.env);
    expect(only(t.console).headers.get('Cookie')).toBeNull();
  });

  test('a body up to 64 KiB is passed on byte for byte; a larger one is refused', async () => {
    const most = 64 * 1024;
    const bytes = new Uint8Array(most).map((_, i) => i % 251);
    const s = site();
    const ok = await worker.fetch(new Request(`${SITE}/auth/flow/verify`, { method: 'POST', body: bytes }), s.env);
    expect(ok.status).toBe(200);
    expect(new Uint8Array(await only(s.console).arrayBuffer())).toEqual(bytes);

    // by what actually arrived
    const large = site();
    const res = await worker.fetch(new Request(`${SITE}/auth/flow/verify`, { method: 'POST', body: new Uint8Array(most + 1) }), large.env);
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'too_large' });
    expect(large.console).toHaveLength(0);

    // and by its declared length, before it is read
    const declared = site();
    const early = await worker.fetch(
      new Request(`${SITE}/auth/flow/verify`, { method: 'POST', headers: { 'Content-Length': String(most + 1) }, body: '{}' }),
      declared.env,
    );
    expect(early.status).toBe(413);
    expect(declared.console).toHaveLength(0);
  });
});

describe('what comes back', () => {
  test('the status, the body, two headers and the account cookies', async () => {
    const reply = () => {
      const headers = new Headers({
        'Content-Type': 'application/json',
        'Retry-After': '60',
        'Cache-Control': 'public, max-age=300',
        Location: 'https://console.impf.ai/',
        'Access-Control-Allow-Origin': '*',
        'X-Internal': 'secret',
      });
      headers.append('Set-Cookie', '__Host-tcs=new-session; Path=/; Max-Age=2592000; Secure; HttpOnly; SameSite=Lax');
      headers.append('Set-Cookie', '__Host-tcb=new-binding; Path=/; Max-Age=86400; Secure; HttpOnly; SameSite=Strict');
      headers.append('Set-Cookie', 'tracker=1; Domain=impf.ai; Path=/');
      headers.append('Set-Cookie', '__Host-tcv=visitor; Path=/; Secure');
      headers.append('Set-Cookie', '__Host-tcsx=lookalike; Path=/; Secure');
      return new Response('{"error":"network","retry":60}', { status: 429, headers });
    };
    const s = site(reply);
    const res = await worker.fetch(new Request(`${SITE}/auth/signin/start`, { method: 'POST', body: '{}' }), s.env);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'network', retry: 60 });
    expect(names(res.headers)).toEqual(['cache-control', 'content-type', 'retry-after', 'set-cookie']);
    expect(res.headers.get('Content-Type')).toBe('application/json');
    expect(res.headers.get('Retry-After')).toBe('60');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.getSetCookie()).toEqual([
      '__Host-tcs=new-session; Path=/; Max-Age=2592000; Secure; HttpOnly; SameSite=Lax',
      '__Host-tcb=new-binding; Path=/; Max-Age=86400; Secure; HttpOnly; SameSite=Strict',
    ]);
  });

  test('the console unreachable: 503, asked again in ten seconds', async () => {
    const s = site(() => {
      throw new Error('the binding failed');
    });
    const res = await worker.fetch(new Request(`${SITE}/auth/me`), s.env);
    expect(res.status).toBe(503);
    expect(res.headers.get('Retry-After')).toBe('10');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: 'unavailable' });
  });
});

describe('without the console', () => {
  test.each([
    ['GET', '/auth/me'],
    ['POST', '/auth/pass'],
    ['GET', '/account'],
    ['PUT', '/auth/me'],
  ])('%s %s answers 404 accounts_off', async (method, path) => {
    const assets = binding();
    const res = await worker.fetch(new Request(SITE + path, { method, body: method === 'POST' ? '{}' : undefined }), { ASSETS: assets.fetcher });
    expect(res.status).toBe(404);
    expect(res.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: 'accounts_off' });
    expect(assets.seen).toHaveLength(0);
  });

  test('the site is still served', async () => {
    const assets = binding(() => new Response('<!doctype html>', { status: 200 }));
    const request = new Request(`${SITE}/auth/logo.png`);
    const res = await worker.fetch(request, { ASSETS: assets.fetcher });
    expect(await res.text()).toBe('<!doctype html>');
    expect(only(assets.seen)).toBe(request);
  });
});
