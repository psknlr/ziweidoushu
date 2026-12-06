/**
 * ZiXi on Cloudflare — the Worker in front of https://zixi.impf.ai (cloud/zixi/README.md).
 *
 * The site is static: Cloudflare serves the files of the web build itself, and this Worker runs first only for
 * /auth/…, /account and /account/…, /api/… and for one file name, /index.html (wrangler.toml: run_worker_first).
 *
 * /auth/… and /account/… are the sign-in API of the TaoChronos account console. The console answers only requests
 * of its own origin and keeps its session in host-only cookies, so the page asks this origin and the Worker passes
 * the request on over the service binding CONSOLE — the same way TaoChronos's own site does (its
 * cloud/site/src/account.js, `proxy`):
 *
 *   to the console    the headers in FORWARD, the two account cookies, the visitor's address and country as the
 *                     edge set them — and nothing else: no Authorization, no other cookie
 *   to the browser    the status and the body, Content-Type and Retry-After, the two account cookies
 *                     (`__Host-`: they belong to this host alone), Cache-Control: no-store
 *
 * Without the binding (a deploy on an account that has no console) nobody signs in and the site still serves.
 *
 * /api/me/… is a signed-in person's conversation history (./history.ts): the one thing of a person's that is
 * stored here, when they keep their history in their account. The Worker asks the console whose session the
 * request carries, and passes the request to that person's own store (a Durable Object named after their account
 * id). Everything else of a person's (profile, food log, memory, charts) stays in the browser.
 *
 * /index.html is the entry page under its file name, which the app's service worker asks for to keep as its
 * offline page. Cloudflare's file serving answers that name with a redirect to /, and a redirected answer cannot
 * stand in for a page later; so the Worker answers it with the page itself.
 */

import { type Atomic, HISTORY_LIMITS, HistoryCore, historyApi, type Sql } from './history.js';

/** The Workers types this module needs, declared here instead of depending on @cloudflare/workers-types. */
export interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

/** A Durable Object namespace: an object by its name. */
export interface ObjectNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): Fetcher;
}

/** A rate limit binding: false from `success` once the key is over its limit. */
export interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  /** The files of the web build (wrangler.toml: [assets]). */
  ASSETS: Fetcher;
  /** The TaoChronos console Worker; bound at deploy time only when the account has it (deploy.sh). */
  CONSOLE?: Fetcher;
  /** A signed-in person's conversation history: one object a person (wrangler.toml: UserHistory). */
  HISTORY?: ObjectNamespace;
  /** Requests to /api/me a minute, per address (wrangler.toml: [[ratelimits]]). */
  HISTORY_LIMIT?: RateLimit;
}

/** The console's paths a page may use: its sign-in and the person's account — not its own page, not /console/…. */
const ACCOUNT_PATH = /^\/(?:auth\/[a-z][a-z/-]{0,60}|account(?:\/[a-z][a-z/-]{0,60})?)$/;
/** The session, and the browser's binding to a sign-in it began. */
const KEPT_COOKIES = new Set(['__Host-tcs', '__Host-tcb']);
const FORWARD = ['Content-Type', 'Accept', 'Origin', 'Sec-Fetch-Site', 'Sec-Fetch-Mode', 'Sec-Fetch-Dest', 'User-Agent', 'Accept-Language'];
/** Set by Cloudflare's edge on every request; a client cannot choose them. The console limits sign-in attempts by them. */
const EDGE = ['CF-Connecting-IP', 'CF-IPCountry'];
const BACK = ['Content-Type', 'Retry-After'];
const MOST_BODY = 64 * 1024;

const json = (data: unknown, status: number, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

/** The account's own cookies of a Cookie header, and nothing else of it. */
function accountCookies(header: string | null): string {
  return (header ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => KEPT_COOKIES.has(part.split('=')[0] ?? ''))
    .join('; ');
}

/** /auth/… and /account/…, passed on to the console as the browser asked them. */
async function proxy(request: Request, env: Env, url: URL): Promise<Response> {
  if (!env.CONSOLE) return json({ error: 'accounts_off' }, 404);
  if (request.method !== 'GET' && request.method !== 'POST') return json({ error: 'method' }, 405);

  const headers = new Headers();
  for (const name of [...FORWARD, ...EDGE]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const cookies = accountCookies(request.headers.get('Cookie'));
  if (cookies) headers.set('Cookie', cookies);

  let body: ArrayBuffer | undefined;
  if (request.method === 'POST') {
    // refused by its declared length first, then by what actually arrived
    if (Number(request.headers.get('Content-Length') || '0') > MOST_BODY) return json({ error: 'too_large' }, 413);
    body = await request.arrayBuffer();
    if (body.byteLength > MOST_BODY) return json({ error: 'too_large' }, 413);
  }

  let res: Response;
  try {
    // this origin stays in the URL: the console checks a Turnstile token against the host it was solved on
    res = await env.CONSOLE.fetch(
      new Request(`${url.origin}${url.pathname}${url.search}`, { method: request.method, headers, body, redirect: 'manual' }),
    );
  } catch (err) {
    console.error('accounts', err instanceof Error ? err.name : 'Error'); // never the request: it may carry a password
    return json({ error: 'unavailable' }, 503, { 'Retry-After': '10' });
  }

  // a sign-out, or a session that changed: what this instance remembered of it goes
  if (request.method === 'POST') await forgetSession(request);

  const out = new Response(res.body, { status: res.status });
  for (const name of BACK) {
    const value = res.headers.get(name);
    if (value !== null) out.headers.set(name, value);
  }
  for (const cookie of res.headers.getSetCookie()) {
    if (/^__Host-tc[sb]=/.test(cookie)) out.headers.append('Set-Cookie', cookie);
  }
  out.headers.set('Cache-Control', 'no-store');
  return out;
}

// ---------------------------------------------------------------- a signed-in person's conversation history

const SESSION = '__Host-tcs';
const USER = /^usr_[0-9a-z]{26}$/;
const MINUTE = 60_000;

/**
 * The sessions this instance asked the console about, for a minute each (a digest of the cookie → whose it is):
 * a session that ended stops within that minute, and at once on the instance its sign-out passed through.
 */
export const sessions = new Map<string, { user: string; until: number }>();

function cookie(header: string | null, name: string): string {
  for (const part of (header ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return '';
}

async function digest(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function forgetSession(request: Request): Promise<void> {
  const token = cookie(request.headers.get('Cookie'), SESSION);
  if (token) sessions.delete(await digest(token));
}

/**
 * Whose session a request carries: their account id, or null (no session, or one the console does not know).
 * Throws when the console cannot be asked: that is the site's failure, not a person signed out.
 */
async function signedIn(request: Request, console_: Fetcher, now: number): Promise<string | null> {
  const token = cookie(request.headers.get('Cookie'), SESSION);
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(token)) return null;
  const key = await digest(token);
  const known = sessions.get(key);
  if (known && known.until > now) return known.user;
  const res = await console_.fetch(new Request('https://console.internal/auth/me', { headers: { Cookie: `${SESSION}=${token}`, Accept: 'application/json' } }));
  if (res.status === 401) {
    sessions.delete(key);
    return null;
  }
  if (res.status !== 200) throw new Error(`accounts ${res.status}`);
  const me = (await res.json().catch(() => null)) as { user?: unknown } | null;
  const user = String(me?.user ?? '');
  if (!USER.test(user)) return null;
  if (sessions.size > 5000) sessions.clear(); // a bound, not a cache policy: an instance lives minutes
  sessions.set(key, { user, until: now + MINUTE });
  return user;
}

/**
 * /api/me/…: the request is the page's own (same origin, and it names the person it is for), the session is the
 * console's, and the store is that person's.
 */
async function history(request: Request, env: Env, url: URL): Promise<Response> {
  if (!url.pathname.startsWith('/api/me/')) return json({ error: 'not_found' }, 404);
  if (!env.CONSOLE || !env.HISTORY) return json({ error: 'history_off' }, 404);
  const method = request.method;
  if (method !== 'GET' && method !== 'PUT' && method !== 'DELETE') return json({ error: 'method' }, 405);
  // only this site's own page: a browser says where a request comes from, and another site's page cannot add the
  // X-Zixi-User header without asking first (and this API answers no such asking)
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  const origin = request.headers.get('Origin');
  if ((fetchSite && fetchSite !== 'same-origin') || (origin && origin !== url.origin)) return json({ error: 'origin' }, 403);
  const named = request.headers.get('X-Zixi-User') ?? '';
  if (!USER.test(named)) return json({ error: 'user' }, 400);
  // the address's limit first: a request with a made-up session is counted before the console is asked anything
  if (env.HISTORY_LIMIT) {
    let within = true;
    try {
      within = (await env.HISTORY_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' })).success;
    } catch (err) {
      // the limiter failing is not the person's fault: the request goes on, counted by the zone's own limit only
      console.error('history limit', err instanceof Error ? err.name : 'Error');
    }
    if (!within) return json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' });
  }
  // refused by its declared length before anything is read
  if (Number(request.headers.get('Content-Length') || '0') > HISTORY_LIMITS.maxItem + 4096) return json({ error: 'too_large', most: HISTORY_LIMITS.maxItem }, 413);

  let user: string | null;
  try {
    user = await signedIn(request, env.CONSOLE, Date.now());
  } catch (err) {
    console.error('history', err instanceof Error ? err.name : 'Error');
    return json({ error: 'unavailable' }, 503, { 'Retry-After': '10' });
  }
  if (!user) return json({ error: 'sign_in' }, 401);
  // the page says whose history it means: a browser whose session has become another person's (signed in again
  // in another tab) is refused, and two people's conversations are never mixed
  if (named !== user) return json({ error: 'user' }, 409);

  const headers = new Headers();
  const type = request.headers.get('Content-Type');
  if (type) headers.set('Content-Type', type);
  const body = method === 'PUT' ? await request.arrayBuffer() : undefined;
  if (body && body.byteLength > HISTORY_LIMITS.maxItem + 4096) return json({ error: 'too_large', most: HISTORY_LIMITS.maxItem }, 413);
  let res: Response;
  try {
    const store = env.HISTORY.get(env.HISTORY.idFromName(`history:${user}`));
    res = await store.fetch(new Request(`https://history.internal${url.pathname}${url.search}`, { method, headers, body }));
  } catch (err) {
    console.error('history', err instanceof Error ? err.name : 'Error'); // never the request: it carries a conversation
    return json({ error: 'unavailable' }, 503, { 'Retry-After': '10' });
  }
  return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

/**
 * One person's conversation history: a Durable Object with its own SQLite database, named `history:<account id>`
 * by the Worker above. It answers the requests the Worker passes to it and nothing else reaches it.
 * Never renamed: a new class would leave every person's history behind.
 */
export class UserHistory {
  private readonly core: HistoryCore;

  constructor(state: { storage: { sql: Sql; transactionSync: Atomic } }) {
    // a write of several statements is one transaction: rolled back as a whole if any of it fails
    this.core = new HistoryCore(state.storage.sql, HISTORY_LIMITS, (change) => state.storage.transactionSync(change));
  }

  async fetch(request: Request): Promise<Response> {
    return historyApi(request, new URL(request.url), this.core, Date.now());
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (ACCOUNT_PATH.test(url.pathname)) return proxy(request, env, url);
    if (url.pathname.startsWith('/api/')) return history(request, env, url);
    // the entry page by its file name: the file at /, with the headers `_headers` gives that page, and no redirect
    if (url.pathname === '/index.html') {
      return env.ASSETS.fetch(new Request(`${url.origin}/${url.search}`, { method: request.method, headers: request.headers }));
    }
    // anything else that reached the Worker (a path under /auth/ that is not the console's): a file, or the assets' 404
    return env.ASSETS.fetch(request);
  },
};
