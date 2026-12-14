/**
 * GET /api/direct (cloud/zixi/src/worker.ts): what the installed app gets to ask the model provider itself for an
 * everyday question — given to a signed-in person inside the app only, and only when the site has the key.
 */
import { beforeEach, describe, expect, test } from 'vitest';
import worker, { DIRECT_DEFAULTS, passes, sessions, type Env, type Fetcher } from '../src/worker.js';

const SITE = 'https://zixi.impf.ai';
const ANN = 'usr_00000000000000000000000ann';
const TOKEN = 'a'.repeat(43);
const KEY = 'sk-test-direct-key';
const APP = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 ZiXiApp/0.9.2.40 android';
const BROWSER = 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

function site(extra: Partial<Env> = {}) {
  const asked: Request[] = [];
  const CONSOLE: Fetcher = {
    async fetch(request) {
      asked.push(request);
      const token = /__Host-tcs=([^;]+)/.exec(request.headers.get('Cookie') ?? '')?.[1] ?? '';
      if (token !== TOKEN) return Response.json({ error: 'session' }, { status: 401 });
      return Response.json({ user: ANN, address: 'someone@example.org', tier: 'standard' });
    },
  };
  const env: Env = { ASSETS: { fetch: async () => new Response('a file') }, CONSOLE, DIRECT_KEY: KEY, ...extra };
  return { env, asked };
}

function get(env: Env, options: { ua?: string; signedIn?: boolean; user?: string; headers?: Record<string, string>; method?: string } = {}) {
  const headers: Record<string, string> = {
    'Sec-Fetch-Site': 'same-origin',
    'Sec-Fetch-Mode': 'cors',
    'User-Agent': options.ua ?? APP,
    'CF-Connecting-IP': '203.0.113.7',
    'X-Zixi-User': options.user ?? ANN,
  };
  if (options.signedIn !== false) headers.Cookie = `__Host-tcs=${TOKEN}`;
  Object.assign(headers, options.headers ?? {});
  return worker.fetch(new Request(`${SITE}/api/direct`, { method: options.method ?? 'GET', headers }), env);
}

describe('GET /api/direct', () => {
  beforeEach(() => {
    sessions.clear();
    passes.clear();
  });

  test('a signed-in person inside the app gets the provider, the model, its name and the key, never stored', async () => {
    const { env } = site({ DIRECT_BASE: 'https://api.minimax.io/v1/', DIRECT_MODEL: 'MiniMax-M3', DIRECT_LABEL: 'MiniMax-M3' });
    const res = await get(env);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ base: 'https://api.minimax.io/v1', model: 'MiniMax-M3', label: 'MiniMax-M3', key: KEY });
  });

  test('on iOS too, and with the defaults when the site names no provider', async () => {
    const { env } = site();
    const res = await get(env, { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ZiXiApp/0.9.2 ios' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ base: DIRECT_DEFAULTS.base, model: DIRECT_DEFAULTS.model, label: DIRECT_DEFAULTS.model, key: KEY });
  });

  test('without the key the site has no direct path, and says so before asking anyone anything', async () => {
    for (const DIRECT_KEY of [undefined, '', '   ']) {
      const { env, asked } = site({ DIRECT_KEY });
      const res = await get(env);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'direct_off' });
      expect(asked).toHaveLength(0);
    }
  });

  test('a provider address that is not plain https turns the direct path off rather than sending the key there', async () => {
    for (const DIRECT_BASE of ['http://api.minimax.io/v1', 'https://user:pw@api.minimax.io/v1', 'https://api.minimax.io/v1?x=1', 'not a url']) {
      const { env } = site({ DIRECT_BASE });
      const res = await get(env);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'direct_off' });
    }
  });

  test('a browser is not the app: it keeps asking through /api/chat', async () => {
    const { env, asked } = site();
    for (const ua of [BROWSER, 'ZiXiApp/', 'Mozilla/5.0 ZiXiApp/0.9 windows']) {
      const res = await get(env, { ua });
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'app_only' });
    }
    expect(asked).toHaveLength(0);
  });

  test('signed out, or a session the console does not know: 401, and no key', async () => {
    const { env } = site();
    const out = await get(env, { signedIn: false });
    expect(out.status).toBe(401);
    expect(await out.json()).toEqual({ error: 'sign_in' });
    const made = await get(env, { headers: { Cookie: `__Host-tcs=${'z'.repeat(43)}` } });
    expect(made.status).toBe(401);
    expect(JSON.stringify(await made.json())).not.toContain(KEY);
  });

  test('another site’s page, or a page naming someone else, gets nothing', async () => {
    const { env } = site();
    const cross = await get(env, { headers: { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://elsewhere.example' } });
    expect(cross.status).toBe(403);
    const other = await get(env, { user: 'usr_00000000000000000000000ben' });
    expect(other.status).toBe(409);
    const none = await get(env, { user: '' });
    expect(none.status).toBe(400);
    for (const res of [cross, other, none]) expect(JSON.stringify(await res.json())).not.toContain(KEY);
  });

  test('only GET', async () => {
    const { env } = site();
    const res = await get(env, { method: 'POST' });
    expect(res.status).toBe(405);
  });

  test('without accounts on the site nobody is signed in, so nobody gets the key', async () => {
    const { env } = site();
    delete env.CONSOLE;
    const res = await get(env);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'accounts_off' });
  });
});
