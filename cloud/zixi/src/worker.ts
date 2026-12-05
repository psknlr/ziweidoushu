/**
 * ZiXi on Cloudflare — the Worker in front of https://zixi.impf.ai (cloud/zixi/README.md).
 *
 * The site is static: Cloudflare serves the files of the web build itself, and this Worker runs first only for
 * /auth/…, /account and /account/… and for one file name, /index.html (wrangler.toml: run_worker_first).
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
 * Nothing is stored here: ZiXi keeps a person's data in the browser.
 *
 * /index.html is the entry page under its file name, which the app's service worker asks for to keep as its
 * offline page. Cloudflare's file serving answers that name with a redirect to /, and a redirected answer cannot
 * stand in for a page later; so the Worker answers it with the page itself.
 */

/** The Workers types this module needs, declared here instead of depending on @cloudflare/workers-types. */
export interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  /** The files of the web build (wrangler.toml: [assets]). */
  ASSETS: Fetcher;
  /** The TaoChronos console Worker; bound at deploy time only when the account has it (deploy.sh). */
  CONSOLE?: Fetcher;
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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (ACCOUNT_PATH.test(url.pathname)) return proxy(request, env, url);
    // the entry page by its file name: the file at /, with the headers `_headers` gives that page, and no redirect
    if (url.pathname === '/index.html') {
      return env.ASSETS.fetch(new Request(`${url.origin}/${url.search}`, { method: request.method, headers: request.headers }));
    }
    // anything else that reached the Worker (a path under /auth/ that is not the console's): a file, or the assets' 404
    return env.ASSETS.fetch(request);
  },
};
