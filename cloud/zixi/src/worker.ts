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
 * /api/me/… is a signed-in person's optional cloud conversation history (./history.ts).
 * The Worker asks the console whose session the
 * request carries, and passes the request to that person's own store (a Durable Object named after their account
 * id). Profiles, food logs, memory and charts stay in the browser.
 *
 * /api/newyear… is the New Year edition (./newyear.ts): a yearly report and readings, written on the server from a chart
 * computed on the server, each person's in an object of their own for a day. What they cost is in the ledger beside the
 * invitations (./newyear-ledger.ts), never in the questions a day.
 *
 * /api/pay/… is the optional count-pack checkout. Payment records live in their own object.
 * No metering of chat, invitations or chart readings goes through it.
 *
 * /api/chat and /api/promo… are a signed-in person's questions to ZiXi's model and their invitations
 * (./promo.ts): a question is counted against the person's number for the day before it goes on to TaoChronos's
 * model relay (the service binding RELAY), with the relay's pass for that person, which the Worker asks the console
 * for and never hands to the page (/auth/pass is not passed on: with a pass of its own, a page could ask the relay
 * without being counted).
 *
 * /api/direct gives the installed app (Android, iOS) what it needs to ask ZiXi's model provider itself for an
 * everyday question — the provider's address, the model and the key — so that those questions pass neither through
 * this Worker nor through the relay, and are not counted (the owner's choice: questions answered from the phone cost
 * the site nothing). Only a signed-in person, inside the app, gets it; a browser keeps asking through /api/chat.
 *
 * /index.html is the entry page under its file name, which the app's service worker asks for to keep as its
 * offline page. Cloudflare's file serving answers that name with a redirect to /, and a redirected answer cannot
 * stand in for a page later; so the Worker answers it with the page itself.
 */

import { withCheckoutImage } from './checkout-qr.js';
import { ReadingWallet, readingConfig, publicReadingPay } from './newyear-pay.js';
import { type PackEnv, packConfig, publicPack } from './count-pack.js';
export { ZixiPayments } from './count-pack.js';
import { type Atomic, HISTORY_LIMITS, HistoryCore, historyApi, type Sql } from './history.js';
import { NewYearLedger, type NewYearStatus } from './newyear-ledger.js';
import { type NewYearDeps, type NewYearEnv, matchReport, newYearJob, newYearPublic, newYearRead, newYearRules } from './newyear.js';
import { CALL_MS, CALL_TOKENS, type JobAsk, type JobAuth, ModelError, NewYearJobs, readAnswer, type Said, SILENT_MS, THINK_MS } from './newyear-jobs.js';
import { type Admission, CODE, PROMO_RULES, PromoCore, type PromoRules, type PromoStatus, TURN, promoApi } from './promo.js';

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

export interface Env extends PackEnv, NewYearEnv {
  /** The files of the web build (wrangler.toml: [assets]). */
  ASSETS: Fetcher;
  /** The TaoChronos console Worker; bound at deploy time only when the account has it (deploy.sh). */
  CONSOLE?: Fetcher;
  /** A signed-in person's conversation history: one object a person (wrangler.toml: UserHistory). */
  HISTORY?: ObjectNamespace;
  /** Requests to /api/me a minute, per address (wrangler.toml: [[ratelimits]]); /api/chat and /api/promo too. */
  HISTORY_LIMIT?: RateLimit;
  /** Questions a day and invitations: one object for all (wrangler.toml: ZixiPromo). */
  PROMO?: ObjectNamespace;
  /** A person's New Year reports and readings while they are written: one object a person (wrangler.toml: ZixiNewYear). */
  NEWYEAR?: ObjectNamespace;
  /** TaoChronos's model relay (the Worker taochronos-relay); bound at deploy time when the account has it (deploy.sh). */
  RELAY?: Fetcher;
  /** The relay's address, asked over the public internet when RELAY is not bound. */
  RELAY_URL?: string;
  /** The numbers of ./promo.ts (wrangler.toml [vars]): questions a day, more a day for each person invited this month, an account's days as new. */
  PROMO_BASE?: string;
  PROMO_PER_REFERRAL?: string;
  PROMO_NEW_DAYS?: string;
  /**
   * The model provider the installed app asks itself, for everyday questions (GET /api/direct): the key (a secret,
   * set in Cloudflare, never in the repository), the provider's OpenAI-compatible address, the model and the name an
   * answer is shown under (wrangler.toml [vars]). Without the key every question goes through /api/chat as before.
   */
  DIRECT_KEY?: string;
  DIRECT_BASE?: string;
  DIRECT_MODEL?: string;
  DIRECT_LABEL?: string;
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

/**
 * Paths of the console a page here may not use. /auth/pass gives the relay's pass to whoever is signed in: here the
 * Worker asks for it itself (relayPass), so that every question goes through /api/chat and is counted.
 */
const NOT_HERE = new Set(['/auth/pass']);

/** /auth/… and /account/…, passed on to the console as the browser asked them. */
async function proxy(request: Request, env: Env, url: URL): Promise<Response> {
  if (!env.CONSOLE) return json({ error: 'accounts_off' }, 404);
  if (NOT_HERE.has(url.pathname)) return json({ error: 'not_here' }, 404);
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

// ---------------------------------------------------------------- who is asking

const SESSION = '__Host-tcs';
const USER = /^usr_[0-9a-z]{26}$/;
const MINUTE = 60_000;

/** A signed-in person: their account id, and their tier at TaoChronos ("standard", "super_vip", …). */
export interface Person {
  user: string;
  tier: string;
}

/**
 * The sessions this instance asked the console about, for a minute each (a digest of the cookie → whose it is):
 * a session that ended stops within that minute, and at once on the instance its sign-out passed through.
 */
export const sessions = new Map<string, Person & { until: number }>();
/** The relay's passes this instance asked the console for (a digest of the session cookie → the pass), until two minutes before each ends. */
export const passes = new Map<string, { pass: string; until: number }>();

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
  if (!token) return;
  const key = await digest(token);
  sessions.delete(key);
  passes.delete(key);
}

const sessionToken = (request: Request): string => {
  const token = cookie(request.headers.get('Cookie'), SESSION);
  return /^[A-Za-z0-9_-]{20,200}$/.test(token) ? token : '';
};

/**
 * Whose session a request carries, or null (no session, or one the console does not know).
 * Throws when the console cannot be asked: that is the site's failure, not a person signed out.
 */
async function signedIn(request: Request, console_: Fetcher, now: number, fresh = false): Promise<Person | null> {
  const token = sessionToken(request);
  if (!token) return null;
  const key = await digest(token);
  const known = sessions.get(key);
  if (!fresh && known && known.until > now) return { user: known.user, tier: known.tier };
  const res = await console_.fetch(new Request('https://console.internal/auth/me', { headers: { Cookie: `${SESSION}=${token}`, Accept: 'application/json' } }));
  if (res.status === 401) {
    sessions.delete(key);
    passes.delete(key);
    return null;
  }
  if (res.status !== 200) throw new Error(`accounts ${res.status}`);
  const me = (await res.json().catch(() => null)) as { user?: unknown; tier?: unknown } | null;
  const user = String(me?.user ?? '');
  if (!USER.test(user)) return null;
  const tier = typeof me?.tier === 'string' ? me.tier : 'standard';
  if (sessions.size > 5000) sessions.clear(); // a bound, not a cache policy: an instance lives minutes
  sessions.set(key, { user, tier, until: now + MINUTE });
  return { user, tier };
}

/**
 * The checks every /api/… request passes before anything of the person's is touched: the request is the page's own
 * (same origin, and it names the person it is for), it is within its address's limit, and its session is the
 * console's and that person's. The person, or the answer that refuses the request.
 */
async function person(request: Request, env: Env, url: URL, fresh = false): Promise<Person | Response> {
  if (!env.CONSOLE) return json({ error: 'accounts_off' }, 404);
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
      console.error('api limit', err instanceof Error ? err.name : 'Error');
    }
    if (!within) return json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' });
  }
  let who: Person | null;
  try {
    // The payment routes always check the current session, even on the next request within a minute.
    who = await signedIn(request, env.CONSOLE, Date.now(), fresh || url.pathname.startsWith('/api/pay/'));
  } catch (err) {
    console.error('accounts', err instanceof Error ? err.name : 'Error');
    return json({ error: 'unavailable' }, 503, { 'Retry-After': '10' });
  }
  if (!who) return json({ error: 'sign_in' }, 401);
  // the page says whose request it is: a browser whose session has become another person's (signed in again in
  // another tab) is refused, and two people's data are never mixed
  if (named !== who.user) return json({ error: 'user' }, 409);
  return who;
}

// ---------------------------------------------------------------- a signed-in person's conversation history

/** /api/me/…: the person's own store. */
async function history(request: Request, env: Env, url: URL): Promise<Response> {
  if (!url.pathname.startsWith('/api/me/')) return json({ error: 'not_found' }, 404);
  if (!env.CONSOLE || !env.HISTORY) return json({ error: 'history_off' }, 404);
  const method = request.method;
  if (method !== 'GET' && method !== 'PUT' && method !== 'DELETE') return json({ error: 'method' }, 405);
  // refused by its declared length before anything is read
  if (Number(request.headers.get('Content-Length') || '0') > HISTORY_LIMITS.maxItem + 4096) return json({ error: 'too_large', most: HISTORY_LIMITS.maxItem }, 413);
  const who = await person(request, env, url);
  if (who instanceof Response) return who;

  const headers = new Headers();
  const type = request.headers.get('Content-Type');
  if (type) headers.set('Content-Type', type);
  const body = method === 'PUT' ? await request.arrayBuffer() : undefined;
  if (body && body.byteLength > HISTORY_LIMITS.maxItem + 4096) return json({ error: 'too_large', most: HISTORY_LIMITS.maxItem }, 413);
  let res: Response;
  try {
    const store = env.HISTORY.get(env.HISTORY.idFromName(`history:${who.user}`));
    res = await store.fetch(new Request(`https://history.internal${url.pathname}${url.search}`, { method, headers, body }));
  } catch (err) {
    console.error('history', err instanceof Error ? err.name : 'Error'); // never the request: it carries a conversation
    return json({ error: 'unavailable' }, 503, { 'Retry-After': '10' });
  }
  return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

// ---------------------------------------------------------------- questions a day and invitations (./promo.ts)

/** A super VIP at TaoChronos (an administrator is one too) has no daily number here. */
const unlimited = (who: Person): boolean => who.tier === 'super_vip';

/** The one object that keeps the questions and the invitations. */
async function promo<T>(env: Env, op: string, body: Record<string, unknown>): Promise<T> {
  if (!env.PROMO) throw new Error('no promo');
  const store = env.PROMO.get(env.PROMO.idFromName('promo'));
  const res = await store.fetch(new Request(`https://promo.internal/${op}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
  if (!res.ok) throw new Error(`promo ${res.status}`);
  return (await res.json()) as T;
}

/** The numbers a page shows, as headers on an answer: today's number (or "none"), how many are counted, how many are left. */
function quotaHeaders(status: PromoStatus): Record<string, string> {
  return {
    'X-Zixi-Limit': status.limit === null ? 'none' : String(status.limit),
    'X-Zixi-Used': String(status.used),
    'X-Zixi-Left': status.left === null ? 'none' : String(status.left),
    'X-Zixi-Referrals': String(status.referrals),
  };
}

/**
 * The relay's pass for the person whose session this is, asked of the console as the page used to ask it
 * (POST /auth/pass, from this origin) and kept until two minutes before it ends. null: the session has ended.
 * `least`: how long it must still hold, for work that goes on after this request (a kept one that ends sooner is not used).
 */
async function relayPass(request: Request, env: Env, url: URL, now: number, least = 0): Promise<string | null> {
  const token = sessionToken(request);
  if (!token || !env.CONSOLE) return null;
  const key = await digest(token);
  const known = passes.get(key);
  if (known && known.until > now + least) return known.pass;
  const headers = new Headers({ Cookie: `${SESSION}=${token}`, Accept: 'application/json', 'Content-Type': 'application/json', Origin: url.origin, 'Sec-Fetch-Site': 'same-origin' });
  for (const name of ['User-Agent', ...EDGE]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const res = await env.CONSOLE.fetch(new Request(`${url.origin}/auth/pass`, { method: 'POST', headers, body: '{}' }));
  if (res.status === 401) return null;
  if (res.status !== 200) throw new Error(`pass ${res.status}`);
  const r = (await res.json().catch(() => null)) as { pass?: unknown; seconds?: unknown } | null;
  if (typeof r?.pass !== 'string') throw new Error('pass');
  const seconds = Number(r.seconds) > 0 ? Number(r.seconds) : 600;
  if (passes.size > 5000) passes.clear();
  passes.set(key, { pass: r.pass, until: now + Math.max(30_000, seconds * 1000 - 120_000) });
  return r.pass;
}

/** A browser's own headers the relay reads (what it checks a page by, security/sentinel.js), passed on as they came. */
const TO_RELAY = [
  'Accept',
  'Accept-Language',
  'User-Agent',
  'Origin',
  'Referer',
  'Sec-Fetch-Site',
  'Sec-Fetch-Mode',
  'Sec-Fetch-Dest',
  'Sec-Ch-Ua',
  'Sec-Ch-Ua-Mobile',
  'Sec-Ch-Ua-Platform',
  ...EDGE,
];
const FROM_RELAY = ['Content-Type', 'Retry-After'];
/** A chat request at the most, as the relay takes it (its MAX_BODY_BYTES). */
const MOST_CHAT = 2_000_000;

/** POST /api/chat: one request of a question to Tao-R1, counted (or refused) first. */
async function chat(request: Request, env: Env, url: URL): Promise<Response> {
  if (!env.CONSOLE || !env.PROMO) return json({ error: 'chat_off' }, 404);
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  if (Number(request.headers.get('Content-Length') || '0') > MOST_CHAT) return json({ error: 'too_large' }, 413);
  const turn = request.headers.get('X-Tao-Turn') ?? '';
  if (!TURN.test(turn)) return json({ error: 'turn' }, 400);
  const who = await person(request, env, url);
  if (who instanceof Response) return who;
  const body = await request.arrayBuffer();
  if (body.byteLength > MOST_CHAT) return json({ error: 'too_large' }, 413);

  const now = Date.now();
  let admission: Admission;
  try {
    admission = await promo<Admission>(env, 'admit', { user: who.user, turn, unlimited: unlimited(who) });
  } catch (err) {
    console.error('promo', err instanceof Error ? err.name : 'Error');
    return json({ error: 'unavailable' }, 503, { 'Retry-After': '10' });
  }
  const counted = quotaHeaders(admission);
  if (!admission.ok) {
    const retry = Math.max(60, Math.ceil((admission.resetsAt - now) / 1000));
    return json({ error: { type: 'zixi_quota', message: 'daily questions used' }, quota: admission }, 429, { ...counted, 'Retry-After': String(retry) });
  }
  // what was counted for this request is given back when the question did not reach the model
  const giveBack = async (): Promise<void> => {
    if (!admission.counted) return;
    try {
      await promo(env, 'refund', { user: who.user, turn, day: admission.day });
    } catch (err) {
      console.error('promo refund', err instanceof Error ? err.name : 'Error');
    }
  };

  let pass: string | null;
  try {
    pass = await relayPass(request, env, url, now);
  } catch (err) {
    console.error('pass', err instanceof Error ? err.name : 'Error');
    await giveBack();
    return json({ error: 'unavailable' }, 503, { 'Retry-After': '10' });
  }
  if (!pass) {
    await giveBack();
    return json({ error: { type: 'sign_in', message: 'sign in again' } }, 401);
  }

  const headers = new Headers({ 'Content-Type': 'application/json', 'X-Tao-Account': pass, 'X-Tao-Turn': turn });
  for (const name of TO_RELAY) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const base = (env.RELAY_URL || 'https://chat-api.impf.ai').replace(/\/+$/, '');
  const ask = new Request(`${base}/v1/chat/completions`, { method: 'POST', headers, body });
  let res: Response;
  try {
    res = await (env.RELAY ? env.RELAY.fetch(ask) : fetch(ask));
  } catch (err) {
    console.error('relay', err instanceof Error ? err.name : 'Error'); // never the request: it carries the conversation
    await giveBack();
    return json({ error: { type: 'unavailable', message: 'model service unreachable' } }, 502, { 'Retry-After': '10' });
  }
  if (!res.ok) await giveBack();
  if (res.status === 401) {
    // the relay no longer takes this pass: the next request asks for a new one
    const token = sessionToken(request);
    if (token) passes.delete(await digest(token));
  }
  const out = new Response(res.body, { status: res.status });
  for (const name of FROM_RELAY) {
    const value = res.headers.get(name);
    if (value !== null) out.headers.set(name, value);
  }
  // what the page shows: the count as it stands after this request (a question the relay refused is not counted)
  const shown = res.ok || !admission.counted ? admission : { ...admission, used: admission.used - 1, left: admission.left === null ? null : admission.left + 1 };
  for (const [name, value] of Object.entries(quotaHeaders(shown))) out.headers.set(name, value);
  out.headers.set('Cache-Control', 'no-store');
  return out;
}

/**
 * GET /api/promo: the person's day (questions counted, today's number, invitations this month) and their invitation
 * code. POST /api/promo/claim { code }: the person, whose account is new, accepts an invitation.
 */
async function promoRoute(request: Request, env: Env, url: URL): Promise<Response> {
  if (!env.CONSOLE || !env.PROMO) return json({ error: 'promo_off' }, 404);
  const claiming = url.pathname === '/api/promo/claim';
  if (claiming ? request.method !== 'POST' : request.method !== 'GET') return json({ error: 'method' }, 405);
  if (Number(request.headers.get('Content-Length') || '0') > 1024) return json({ error: 'too_large' }, 413);
  const who = await person(request, env, url);
  if (who instanceof Response) return who;
  try {
    if (!claiming) {
      const [status, invite, newYear] = await Promise.all([
        promo<PromoStatus>(env, 'status', { user: who.user, unlimited: unlimited(who) }),
        promo<{ code: string }>(env, 'invite', { user: who.user }),
        // the New Year edition's own balance, under its own name: the questions a day never overwrite it, nor it them
        promo<NewYearStatus>(env, 'newyear/status', { user: who.user, unlimited: unlimited(who) }),
      ]);
      return json({ ...status, tier: who.tier, invite: invite.code, newYear }, 200, quotaHeaders(status));
    }
    const asked = (await request.json().catch(() => null)) as { code?: unknown } | null;
    const code = String(asked?.code ?? '').trim().toLowerCase();
    if (!CODE.test(code)) return json({ ok: false, error: 'unknown_code' }, 200);
    // when the account was made, by the console's own record (GET /account: the person's overview)
    const token = sessionToken(request);
    const res = await env.CONSOLE.fetch(new Request('https://console.internal/account', { headers: { Cookie: `${SESSION}=${token}`, Accept: 'application/json' } }));
    if (res.status === 401) return json({ error: 'sign_in' }, 401);
    if (res.status !== 200) throw new Error(`account ${res.status}`);
    const account = (await res.json().catch(() => null)) as { user?: { id?: unknown; created?: unknown } } | null;
    if (String(account?.user?.id ?? '') !== who.user) return json({ error: 'user' }, 409);
    const result = await promo<{ ok: boolean }>(env, 'claim', { referee: who.user, code, created: Number(account?.user?.created) });
    return json(result, 200);
  } catch (err) {
    console.error('promo', err instanceof Error ? err.name : 'Error');
    return json({ error: 'unavailable' }, 503, { 'Retry-After': '10' });
  }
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

/** The numbers of ./promo.ts as the deploy sets them (wrangler.toml [vars]); a missing or odd one keeps its default. */
export function promoRules(env: Partial<Env>): PromoRules {
  const pick = (value: string | undefined, fallback: number): number => {
    const n = Number(value);
    return value !== undefined && value !== '' && Number.isInteger(n) && n >= 0 && n <= 1000 ? n : fallback;
  };
  return {
    base: pick(env.PROMO_BASE, PROMO_RULES.base),
    perReferral: pick(env.PROMO_PER_REFERRAL, PROMO_RULES.perReferral),
    newDays: pick(env.PROMO_NEW_DAYS, PROMO_RULES.newDays),
  };
}

/**
 * Questions a day and invitations, for everyone: one Durable Object named "promo" (./promo.ts). Only the Worker
 * above reaches it. Never renamed: a new class would leave every invitation behind.
 */
export class ZixiPromo {
  private readonly core: PromoCore;
  private readonly newYear: NewYearLedger;

  constructor(state: { storage: { sql: Sql; transactionSync: Atomic } }, env: Partial<Env> = {}) {
    const atomic: Atomic = (change) => state.storage.transactionSync(change);
    this.newYear = new NewYearLedger(state.storage.sql, newYearRules(env), atomic);
    // an invitation and the reading credits it gives are one transaction
    this.core = new PromoCore(state.storage.sql, promoRules(env), atomic, undefined, (referee, referrer, now) => this.newYear.award(referee, referrer, now));
  }

  async fetch(request: Request): Promise<Response> {
    return promoApi(request, this.core, Date.now(), this.newYear);
  }
}

// ---------------------------------------------------------------- the New Year edition (./newyear.ts)

/** /api/newyear…: what only this module can say — who asks, their tier, their pass — and the two objects. */
async function newYearRoute(request: Request, env: Env, url: URL): Promise<Response> {
  if (url.pathname === '/api/newyear') {
    if (request.method !== 'GET') return json({ error: 'method' }, 405);
    const info = newYearPublic(env);
    if (url.origin === 'https://zixi.impf.ai' && env.NEWYEAR && env.CONSOLE && env.PROMO && newYearRules(env).generationOn &&
        !APP_MARK.test(request.headers.get('User-Agent') ?? '') && await readingConfig(env)) {
      return json({ ...await info.json() as Record<string, unknown>, readingCheckout: env.ZIXI_NY_PAY_MODE }, 200);
    }
    return info;
  }
  if (!env.CONSOLE || !env.PROMO || !env.NEWYEAR) return json({ error: 'newyear_off' }, 404);
  const matching = url.pathname === '/api/newyear/match';
  const reading = matching || url.pathname === '/api/newyear/read';
  const job = /^\/api\/newyear\/jobs\/([0-9a-f-]{36})$/.exec(url.pathname)?.[1];
  if (!reading && !job) return json({ error: 'not_found' }, 404);
  if (reading && request.method !== 'POST') return json({ error: 'method' }, 405);
  if (Number(request.headers.get('Content-Length') || '0') > 64 * 1024) return json({ error: 'too_large' }, 413);
  // the tier is asked afresh when something is to be drawn on: it counts as it is when the request is accepted
  const who = await person(request, env, url, reading);
  if (who instanceof Response) return who;
  const store = env.NEWYEAR.get(env.NEWYEAR.idFromName(`newyear:${who.user}`));
  const deps: NewYearDeps = {
    user: who.user,
    unlimited: unlimited(who),
    canPay: async () => {
      if (url.origin !== 'https://zixi.impf.ai' || request.headers.get('Origin') !== url.origin ||
          APP_MARK.test(request.headers.get('User-Agent') ?? '') || !await readingConfig(env)) return false;
      const res = await store.fetch(new Request('https://newyear.internal/available', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: who.user }),
      }));
      if (!res.ok) throw new Error('balance unavailable');
      return ((await res.json()) as { available?: boolean }).available === true;
    },
    ledger: (op, body) => promo(env, op, { ...body, user: who.user, unlimited: unlimited(who) }),
    jobs: (method, id, body) => store.fetch(new Request(`https://newyear.internal/${id}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify({ ...body, user: who.user }) } : {}) })),
    auth: async () => {
      const pass = await relayPass(request, env, url, Date.now(), 5 * MINUTE);
      if (!pass) return null;
      const headers: Record<string, string> = {};
      for (const name of TO_RELAY) {
        const value = request.headers.get(name);
        if (value) headers[name] = value;
      }
      return { pass, headers };
    },
  };
  if (matching) return matchReport(request, deps);
  return reading ? newYearRead(request, deps) : newYearJob(request.method, job as string, url.searchParams.get('report') === '1', deps);
}

/**
 * One person's New Year reports and readings (./newyear-jobs.ts), named `newyear:<account id>` by the Worker above. The
 * alarm does the writing, so that it goes on when the page is closed. Never renamed.
 */
export class ZixiNewYear {
  private readonly jobs: NewYearJobs;
  private wallet?: Promise<ReadingWallet | null>;

  private paid() {
    return this.wallet ??= readingConfig(this.env).then(configs => configs
      ? new ReadingWallet(this.state.storage.sql, configs, due => this.state.storage.setAlarm(due)) : null);
  }

  constructor(
    private readonly state: { storage: { sql: Sql; setAlarm(at: number): Promise<void> } },
    private readonly env: Env,
  ) {
    const { sql } = state.storage;
    sql.exec('CREATE TABLE IF NOT EXISTS whose (one INTEGER PRIMARY KEY, user TEXT NOT NULL)');
    this.jobs = new NewYearJobs(sql, {
      now: () => Date.now(),
      model: 'Tao-R1',
      schedule: (at) => state.storage.setAlarm(at),
      lockPaid: async id => (await promo<{ outcome: 'ok' | 'ignored' }>(env, 'newyear/lock-paid', { user: this.user(), id })).outcome,
      pay: async id => {
        const wallet = await this.paid();
        return wallet ? wallet.consume(this.user(), id) : 'pending';
      },
      settle: async (id, end) => (await promo<{ outcome: 'ok' | 'ignored' }>(env, 'newyear/settle', { user: this.user(), id, state: end })).outcome,
      ask: (messages, auth, turn, lean) => this.ask(messages, auth, turn, lean),
    });
  }

  private user(): string {
    return String(this.state.storage.sql.exec('SELECT user FROM whose').toArray()[0]?.user ?? '');
  }

  private async ask(messages: unknown[], auth: JobAuth, turn: string, lean: boolean): Promise<Said> {
    const base = (this.env.RELAY_URL || 'https://chat-api.impf.ai').replace(/\/+$/, '');
    const abort = new AbortController();
    const stop = (): void => abort.abort();
    const whole = setTimeout(stop, CALL_MS);
    const think = setTimeout(stop, THINK_MS);
    let silent = setTimeout(stop, SILENT_MS);
    try {
      const ask = new Request(`${base}/v1/chat/completions`, {
        method: 'POST',
        headers: { ...auth.headers, 'Content-Type': 'application/json', Accept: 'text/event-stream', 'X-Tao-Account': auth.pass, 'X-Tao-Turn': turn },
        body: JSON.stringify({ model: 'Tao-R1', messages, stream: true, stream_options: { include_usage: true }, max_completion_tokens: CALL_TOKENS, ...(lean ? { thinking: { type: 'disabled' } } : {}) }),
        signal: abort.signal,
      });
      return await readAnswer(await (this.env.RELAY ? this.env.RELAY.fetch(ask) : fetch(ask)), abort.signal, (begun) => {
        clearTimeout(silent);
        silent = setTimeout(stop, SILENT_MS);
        if (begun) clearTimeout(think);
      });
    } catch (error) {
      if (error instanceof ModelError) throw error;
      throw new ModelError(abort.signal.aborted ? 'timeout' : 'model');
    } finally {
      for (const timer of [whole, think, silent]) clearTimeout(timer);
    }
  }

  async fetch(request: Request): Promise<Response> {
    const id = new URL(request.url).pathname.slice(1);
    if (request.method === 'POST') {
      const { ask, auth, user, paid, intent, renew } = (await request.json()) as {
        ask: JobAsk; auth: JobAuth; user: string; paid?: boolean; renew?: JobAuth; intent?: { amount: number; requestId: string };
      };
      if (!USER.test(user)) return json({ error: 'user' }, 400);
      this.state.storage.sql.exec('INSERT INTO whose (one, user) VALUES (1, ?) ON CONFLICT(one) DO NOTHING', user);
      if (user !== this.user()) return json({ error: 'user' }, 409);
      if (id === 'wallet' || id === 'available') {
        const wallet = await this.paid();
        if (!wallet) return json({ error: 'pay_off' }, 404);
        if (id === 'wallet') return wallet.handle(user, intent);
        try { return json({ available: await wallet.canPay(user) }, 200); }
        catch { return json({ error: 'pay_unconfirmed' }, 503); }
      }
      if (renew) {
        await this.jobs.renew(id, renew);
        return json({ ok: true }, 202);
      }
      if (paid && !await this.paid()) return json({ error: 'pay_off' }, 404);
      await this.jobs.start(id, ask, auth, paid === true);
      return json({ ok: true }, 202);
    }
    if (request.method === 'DELETE') {
      this.jobs.remove(id);
      return json({ ok: true }, 200);
    }
    const view = this.jobs.view(id);
    return view ? json(view, 200) : json({ error: 'not_found' }, 404);
  }

  async alarm(): Promise<void> {
    await this.jobs.run();
  }
}

// ---------------------------------------------------------------- everyday questions, asked by the app itself

/** What the app's web view adds to its User-Agent (apps/web/capacitor.config.ts): `ZiXiApp/0.9.2.40 android`. */
const APP_MARK = /\bZiXiApp\/[\w.-]+ (?:android|ios)\b/;
/** The provider the app asks when the site names none: MiniMax's international API, nearest to Singapore. */
export const DIRECT_DEFAULTS = { base: 'https://api.minimax.io/v1', model: 'MiniMax-M3' } as const;

/** An https address without its trailing slash, or null. */
function httpsBase(value: string | undefined): string | null {
  const text = (value ?? '').trim().replace(/\/+$/, '');
  if (!text) return null;
  try {
    const u = new URL(text);
    return u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash ? text : null;
  } catch {
    return null;
  }
}

/**
 * GET /api/direct: the provider's address, the model, the name its answers are shown under, and the key, for the
 * installed app to ask the provider itself (apps/web/src/lib/direct-model.ts). Refused unless the site has the key
 * (404 direct_off), the request comes from the app's web view (404 app_only: a browser asks through /api/chat), and
 * it passes the checks of every /api/… request (`person`: this site's own page, within its address's limit, signed
 * in, the person it names). The page keeps the answer in memory only and asks again at the next start, so a key
 * changed in Cloudflare reaches every app within one start; nothing of it is logged.
 */
async function direct(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== 'GET') return json({ error: 'method' }, 405);
  const key = (env.DIRECT_KEY ?? '').trim();
  const base = httpsBase(env.DIRECT_BASE) ?? (env.DIRECT_BASE?.trim() ? null : DIRECT_DEFAULTS.base);
  if (!key || !base) return json({ error: 'direct_off' }, 404);
  if (!APP_MARK.test(request.headers.get('User-Agent') ?? '')) return json({ error: 'app_only' }, 404);
  const who = await person(request, env, url);
  if (who instanceof Response) return who;
  const model = (env.DIRECT_MODEL ?? '').trim() || DIRECT_DEFAULTS.model;
  const label = (env.DIRECT_LABEL ?? '').trim() || model;
  return json({ base, model, label, key }, 200);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (ACCOUNT_PATH.test(url.pathname)) return proxy(request, env, url);
    if (url.pathname.startsWith('/api/pay/newyear/')) {
      const unavailable = () => json({ error: 'pay_off' }, 404);
      if (url.origin !== 'https://zixi.impf.ai' || !env.NEWYEAR || !env.PROMO || !env.CONSOLE ||
          APP_MARK.test(request.headers.get('User-Agent') ?? '') ||
          !newYearRules(env).generationOn || !await readingConfig(env)) return unavailable();
      const who = await person(request, env, url, true);
      if (who instanceof Response) return who;
      if (unlimited(who)) return unavailable();
      try {
        const account = await promo<NewYearStatus>(env, 'newyear/status', { user: who.user, unlimited: false });
        if (!account.hasReport || !account.generationOn) return unavailable();
        const store = env.NEWYEAR.get(env.NEWYEAR.idFromName(`newyear:${who.user}`));
        const response = await publicReadingPay(request, store, who.user, env.ZIXI_NY_PAY_MODE === 'live');
        return url.pathname.endsWith('/purchase') ? await withCheckoutImage(response,
          request.headers.get('Accept')?.includes('application/x-ndjson')) : response;
      } catch { return json({ error: 'pay_unconfirmed' }, 503); }
    }
    if (url.pathname.startsWith('/api/pay/')) {
      if (!packConfig(env) || !env.PAYMENTS || !['/api/pay/catalog', '/api/pay/quota', '/api/pay/purchase', '/api/pay/inspect-products'].includes(url.pathname))
        return json({ error: 'pay_off' }, 404);
      const who = await person(request, env, url);
      if (who instanceof Response) return who;
      return publicPack(request, env, who, url.pathname);
    }
    if (url.pathname === '/api/chat') return chat(request, env, url);
    if (url.pathname === '/api/promo' || url.pathname === '/api/promo/claim') return promoRoute(request, env, url);
    if (url.pathname === '/api/newyear' || url.pathname.startsWith('/api/newyear/')) return newYearRoute(request, env, url);
    if (url.pathname === '/api/direct') return direct(request, env, url);
    if (url.pathname.startsWith('/api/')) return history(request, env, url);
    // the entry page by its file name: the file at /, with the headers `_headers` gives that page, and no redirect
    if (url.pathname === '/index.html') {
      return env.ASSETS.fetch(new Request(`${url.origin}/${url.search}`, { method: request.method, headers: request.headers }));
    }
    // anything else that reached the Worker (a path under /auth/ that is not the console's): a file, or the assets' 404
    return env.ASSETS.fetch(request);
  },
};
