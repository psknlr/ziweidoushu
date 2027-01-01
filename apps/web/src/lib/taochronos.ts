/**
 * TaoChronos accounts and models for ZiXi.
 *
 * Accounts are TaoChronos's own (the same people, passwords, codes and passkeys as chat.impf.ai and
 * console.impf.ai). On zixi.impf.ai the site's Worker passes /auth/... on to the account service, so the page
 * only ever talks to its own origin: the session is an HttpOnly cookie no script can read, and the page knows
 * only what /auth/me answers. There, TaoChronos's default service (Tao-R1) is the one model ZiXi answers with:
 * nothing to set up, no key to enter. Anywhere else (GitHub Pages, the installed apps, a self-hosted copy)
 * /auth/me is not there, nobody signs in, and ZiXi works with a model of the person's own.
 *
 * A question goes to this site's own Worker (POST /api/chat), which counts it against the person's questions for
 * the day (cloud/zixi/src/promo.ts; lib/zixi-quota.ts) and passes it on to TaoChronos's relay (chat-api.impf.ai)
 * with the relay's pass for this person, which only the Worker holds. ZiXi sends nothing but the chat request
 * itself; it never calls the relay's logging or feedback endpoints, so no ZiXi conversation is submitted to
 * TaoChronos's research records.
 */
import { useSyncExternalStore } from 'react';
import { appKind } from './app-enter.js';
import { CUT_REASONS, StreamReader, noAnswerMessage, type StreamDelta } from './reasoning.js';
import { dropInvite, heldInvite, noteQuota, noteQuotaHeaders, quotaSpent, resetQuota } from './zixi-quota.js';
import { noteNewYear, resetNewYear } from './newyear-status.js';
import type { ContentPart } from './ai-channel.js';

export const TAO_SITE = 'https://chat.impf.ai';
/** Where a question is asked: this site's Worker, which counts it and passes it on to the relay. */
export const TAO_CHAT = '/api/chat';
export const TAO_MODEL = 'Tao-R1';
export const TAO_LABEL = 'TaoChronos · Tao-R1';
/**
 * The most one reply may be, which is the relay's own limit. Tao-R1 thinks before it answers and its thinking
 * counts against this number: asked for less (ZiXi used to ask for 8,192), a long train of thought used the
 * whole reply and the answer was never written.
 */
export const MAX_OUTPUT_TOKENS = 32768;
/** an answer that stopped at the output limit is written on from where it stopped, this many times */
export const MAX_CONTINUATIONS = 2;

export interface TaoMe {
  user: string;
  address: string;
  locale?: string;
  password: boolean;
  passkeys: number;
  tier?: string;
}

export interface TaoConfig {
  registration: string;
  turnstile: string | null;
  password?: { least: number; most: number };
}

export interface TaoAnswer {
  ok: boolean;
  status: number;
  error?: string;
  retry?: number | null;
  left?: number | null;
  [key: string]: unknown;
}

/** none: this site has no accounts; out: signed out; in: signed in */
export type TaoState = 'unknown' | 'none' | 'out' | 'in';

export interface TaoAccount {
  state: TaoState;
  me: TaoMe | null;
  config: TaoConfig | null;
  /** the last look could not reach the account service */
  trouble: boolean;
}

let account: TaoAccount = { state: 'unknown', me: null, config: null, trouble: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<TaoAccount>) => {
  account = { ...account, ...patch };
  for (const fn of listeners) fn();
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const getTaoAccount = (): TaoAccount => account;
/** For code outside React: told whenever the account state changes. */
export const onTaoAccount = (fn: () => void): (() => void) => subscribe(fn);
export const useTaoAccount = (): TaoAccount => useSyncExternalStore(subscribe, getTaoAccount, getTaoAccount);

type Fetch = typeof fetch;
let doFetch: Fetch = (...args) => fetch(...args);
/** Tests replace the network. */
export function setTaoFetch(fn: Fetch | null): void {
  doFetch = fn ?? ((...args) => fetch(...args));
}
/** What was shown of one person's day and balance goes with them. */
function forgetPerson(): void {
  resetQuota();
  resetNewYear();
}

/** Tests start from a clean slate. */
export function resetTao(): void {
  account = { state: 'unknown', me: null, config: null, trouble: false };
  probing = null;
  forgetPerson();
}

/** A request to this origin's account API: its JSON, with `ok` and `status`; a network failure is status 0. */
export async function taoApi(method: 'GET' | 'POST', path: string, body?: unknown): Promise<TaoAnswer> {
  try {
    const res = await doFetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ...(data && typeof data === 'object' && !Array.isArray(data) ? data : {}), ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 0, error: 'unavailable' };
  }
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
let probing: Promise<TaoState> | null = null;

/** The site that is served together with the account service. */
export const TAO_HOST = 'zixi.impf.ai';

/**
 * Whether this copy of ZiXi is served together with TaoChronos's account service: zixi.impf.ai itself, or a
 * build made for such a deployment (VITE_TAO_ACCOUNTS=1). Everywhere else (GitHub Pages, the installed apps, a
 * self-hosted copy) there is nothing at /auth/..., so the page does not ask.
 */
export function taoAccountsHere(hostname: string, protocol: string, flag: string | undefined): boolean {
  if (!/^https?:$/.test(protocol)) return false;
  return flag === '1' || hostname === TAO_HOST;
}

/** Whether this page is such a copy: decided by its address and its build, before anything is asked of the network. */
export const taoHere = (): boolean =>
  typeof location !== 'undefined' && taoAccountsHere(location.hostname, location.protocol, (import.meta.env as Record<string, string | undefined> | undefined)?.VITE_TAO_ACCOUNTS);

/**
 * Whether TaoChronos's default service is the model here. It is on every copy served with the account service,
 * signed in or not, and whether or not the service answers right now: such a copy has no model settings to
 * fall back on. Elsewhere nobody can sign in, and the person's own model answers.
 */
export const taoIsService = (state: TaoState, here: boolean = taoHere()): boolean => here || state === 'in' || state === 'out';

/**
 * Who is signed in here, if anyone, and whether this site has accounts at all. An answer that is not the
 * account service's (no such path, a host's own 404 page) means no accounts here. A service that does not
 * answer is asked again, then treated as signed out with `trouble` set.
 */
export function probeTao(retryDelayMs = 1000, here?: boolean): Promise<TaoState> {
  probing ??= (async () => {
    const served = here ?? taoHere();
    if (!served) {
      set({ state: 'none', me: null, trouble: false });
      return 'none' as const;
    }
    for (let i = 0; i < 3; i++) {
      const r = await taoApi('GET', '/auth/me');
      if (r.ok && /^usr_/.test(String(r.user ?? ''))) {
        // another person than before: what was shown of the other's day goes
        if (account.me && account.me.user !== r.user) forgetPerson();
        set({ state: 'in', me: r as unknown as TaoMe, trouble: false });
        return 'in' as const;
      }
      if (r.status === 401 && (r.error === 'session' || r.sign_in)) {
        forgetPerson();
        set({ state: 'out', me: null, trouble: false });
        return 'out' as const;
      }
      if (r.status !== 0 && r.status !== 429 && r.status < 500) {
        set({ state: 'none', me: null, trouble: false });
        return 'none' as const;
      }
      if (i < 2) await wait(retryDelayMs * (i + 1));
    }
    set({ state: 'out', me: null, trouble: true });
    return 'out' as const;
  })().finally(() => {
    probing = null;
  });
  return probing;
}

export async function loadTaoConfig(): Promise<TaoConfig> {
  const r = await taoApi('GET', '/auth/config');
  const config: TaoConfig = r.ok ? { registration: String(r.registration ?? 'off'), turnstile: typeof r.turnstile === 'string' && r.turnstile ? r.turnstile : null, ...(r.password ? { password: r.password as { least: number; most: number } } : {}) } : { registration: 'off', turnstile: null };
  set({ config });
  return config;
}

/** A password as it is sent: Unicode compatibility form, so that what one keyboard types another types too. */
export const normalPassword = (password: string): string => String(password ?? '').normalize('NFKC');

export const taoPasswordSignIn = (email: string, password: string, turnstile: string) => taoApi('POST', '/auth/password/signin', { email, password: normalPassword(password), turnstile });
export const taoStartCode = (email: string, turnstile: string, locale: string) => taoApi('POST', '/auth/signin/start', { email, turnstile, locale });
export const taoResendCode = (flow: string) => taoApi('POST', '/auth/flow/resend', { flow });
export const taoVerifyCode = (flow: string, code: string) => taoApi('POST', '/auth/flow/verify', { flow, code });
/** The second step for an account a passkey guards: a recovery code. */
export const taoSecondStep = (grant: string, recovery: string) => taoApi('POST', '/auth/second', { grant, recovery });

export async function taoSignOut(): Promise<TaoAnswer> {
  const r = await taoApi('POST', '/auth/signout', {});
  forgetPerson();
  set({ state: 'out', me: null });
  return r;
}

// ---- passkeys
const b64u = {
  enc(buf: ArrayBuffer): string {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  dec(text: string): ArrayBuffer {
    const s = String(text).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(s + '==='.slice((s.length + 3) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer as ArrayBuffer;
  },
};

/**
 * Passkeys work in a browser. Inside the installed apps the web view either has no passkey support or refuses a
 * site's passkeys (the app would have to be tied to the site's domain by the app stores' own means), so they are
 * not offered there: a password or an email code signs a person in.
 */
export const passkeysWork = (inApp: boolean = appKind() !== 'web'): boolean =>
  !inApp && typeof window !== 'undefined' && typeof window.PublicKeyCredential === 'function' && Boolean(navigator.credentials);

interface PasskeyOptions {
  challenge: string;
  allowCredentials?: { id: string; type: 'public-key'; transports?: AuthenticatorTransport[] }[];
  [key: string]: unknown;
}

/** A passkey sign-in: the authenticator says whose it is. `cancelled` when the person closed the dialog. */
export async function taoPasskeySignIn(): Promise<TaoAnswer> {
  const o = await taoApi('POST', '/auth/passkey/options', {});
  if (!o.ok) return o;
  const pk = o.publicKey as PasskeyOptions | undefined;
  if (!pk?.challenge) return { ok: false, status: 0, error: 'challenge' };
  let cred: PublicKeyCredential | null;
  try {
    cred = (await navigator.credentials.get({
      publicKey: { ...pk, challenge: b64u.dec(pk.challenge), allowCredentials: (pk.allowCredentials ?? []).map((c) => ({ ...c, id: b64u.dec(c.id) })) } as PublicKeyCredentialRequestOptions,
    })) as PublicKeyCredential | null;
  } catch {
    return { ok: false, status: 0, error: 'cancelled' };
  }
  if (!cred) return { ok: false, status: 0, error: 'cancelled' };
  const r = cred.response as AuthenticatorAssertionResponse;
  const credential = {
    id: cred.id,
    rawId: b64u.enc(cred.rawId),
    type: cred.type,
    authenticatorAttachment: cred.authenticatorAttachment ?? null,
    response: { clientDataJSON: b64u.enc(r.clientDataJSON), authenticatorData: b64u.enc(r.authenticatorData), signature: b64u.enc(r.signature), userHandle: r.userHandle ? b64u.enc(r.userHandle) : null },
    clientExtensionResults: cred.getClientExtensionResults?.() ?? {},
  };
  return taoApi('POST', '/auth/passkey/verify', { credential });
}

// ---- Turnstile, when the account service asks for it
interface TurnstileApi {
  render(box: HTMLElement, options: Record<string, unknown>): string;
  getResponse(id: string): string | undefined;
  reset(id: string): void;
}
let turnstileReady: Promise<TurnstileApi | null> | null = null;
function loadTurnstile(): Promise<TurnstileApi | null> {
  if (!account.config?.turnstile || typeof document === 'undefined') return Promise.resolve(null);
  turnstileReady ??= new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.addEventListener('load', () => resolve((window as unknown as { turnstile?: TurnstileApi }).turnstile ?? null));
    s.addEventListener('error', () => {
      turnstileReady = null;
      resolve(null);
    });
    document.head.append(s);
  });
  return turnstileReady;
}

export interface TurnstileWidget {
  token(): string;
  reset(): void;
  /** the error code the widget last reported, '' when it has none or has passed since */
  problem(): string;
  /** false when the account service asks for a check that could not be loaded */
  available: boolean;
}

/** What the page wants to hear from a widget: an error code when the check cannot be shown or passed, and a pass. */
export interface TurnstileEars {
  failed?(code: string): void;
  passed?(): void;
}

/**
 * What a Turnstile error code means for the person in front of the page. Codes: Cloudflare's "Client-side
 * errors" reference. The first group is the site's own set-up and no visitor can get past it, so it says so
 * instead of asking them to try again.
 */
export function turnstileSaid(code: string, lang: 'en' | 'zh'): string {
  const say = (en: string, zh: string) => (lang === 'zh' ? zh : en);
  const c = String(code).trim();
  if (c === '110200') {
    return say(
      `The human check is not set up for this site yet (Turnstile error ${c}: this hostname is not on the widget's list). Nobody can sign in here until the site's owner adds it.`,
      `本站的人机验证还没有配置好(Turnstile 错误 ${c}:组件的主机名列表里没有本站)。站点管理员把本站加进去之前,这里无法登录。`,
    );
  }
  if (/^(1101|4000)/.test(c)) {
    return say(`The human check is not set up correctly for this site (Turnstile error ${c}). Please tell the site's owner.`, `本站的人机验证配置有误(Turnstile 错误 ${c}),请联系站点管理员。`);
  }
  if (c === '200100') {
    return say(`The human check needs the right time: this device's clock looks wrong (Turnstile error ${c}).`, `人机验证需要正确的时间:本设备的时钟似乎不准(Turnstile 错误 ${c})。`);
  }
  if (c === '200500') {
    return say(`The human check could not be loaded (Turnstile error ${c}). Check your connection or content blocker and reload.`, `人机验证加载失败(Turnstile 错误 ${c}),请检查网络或内容拦截后刷新。`);
  }
  return say(
    `The human check could not be completed${c ? ` (Turnstile error ${c})` : ''}. Reload the page; if it keeps failing, try another browser or network.`,
    `人机验证没有完成${c ? `(Turnstile 错误 ${c})` : ''}。请刷新页面;仍然失败时,换一个浏览器或网络再试。`,
  );
}

/** A Turnstile widget in `box` for one step (`password`, `signin`). Without Turnstile on the site, a token of nothing. */
export async function turnstileWidget(box: HTMLElement, action: string, lang: 'en' | 'zh', ears: TurnstileEars = {}): Promise<TurnstileWidget> {
  if (!account.config?.turnstile) return { token: () => '', reset: () => {}, problem: () => '', available: true };
  const ts = await loadTurnstile();
  if (!ts) return { token: () => '', reset: () => {}, problem: () => '', available: false };
  let problem = '';
  const id = ts.render(box, {
    sitekey: account.config.turnstile,
    action,
    language: lang === 'zh' ? 'zh-cn' : 'en',
    theme: 'dark',
    callback: () => {
      problem = '';
      ears.passed?.();
    },
    // handled here (the page says what it means), so Turnstile does not report it as an unhandled error as well
    'error-callback': (code: unknown) => {
      problem = String(code ?? '') || 'unknown';
      ears.failed?.(String(code ?? ''));
      return true;
    },
  });
  return {
    token: () => ts.getResponse(id) ?? '',
    reset: () => {
      problem = '';
      try {
        ts.reset(id);
      } catch {
        // gone with its box
      }
    },
    problem: () => problem,
    available: true,
  };
}

// ---- this person's questions a day and invitations (lib/zixi-quota.ts; the site's rules: cloud/zixi/src/promo.ts)

/** A request to this site's own API for the person signed in: it names them (X-Zixi-User), as the site requires. */
export async function zixiApi(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<TaoAnswer> {
  const user = account.me?.user;
  if (account.state !== 'in' || !user) return { ok: false, status: 401, error: 'sign_in' };
  try {
    const res = await doFetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json', 'X-Zixi-User': user, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.status === 401) void probeTao();
    return { ...(data && typeof data === 'object' && !Array.isArray(data) ? data : {}), ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 0, error: 'unavailable' };
  }
}

/** Ask the site for this person's day: questions counted and left, invitations this month, their invitation code. */
export async function refreshQuota(): Promise<boolean> {
  const r = await zixiApi('GET', '/api/promo');
  if (r.ok) {
    noteQuota(r);
    noteNewYear(r.newYear);
  }
  return r.ok;
}

let claiming: Promise<string | null> | null = null;
/**
 * The invitation this browser holds (it arrived as ?invite=…), told to the site now that the person is signed in.
 * The site decides whether it counts (a new account, once in its life, not its own). Returns what the site said
 * (`ok`, or why not), or null when there was nothing to tell or the site could not be asked (then it is asked
 * again another time).
 */
export function claimInvite(): Promise<string | null> {
  // one at a time: a second look while the first is on its way shares its answer
  claiming ??= claimOnce().finally(() => {
    claiming = null;
  });
  return claiming;
}

async function claimOnce(): Promise<string | null> {
  const held = heldInvite();
  if (!held || account.state !== 'in') return null;
  const r = await zixiApi('POST', '/api/promo/claim', { code: held.code });
  // not this time: no answer, signed out, the session someone else's, too many requests, the site's failure
  if (r.status === 0 || r.status === 401 || r.status === 409 || r.status === 429 || r.status >= 500) return null;
  dropInvite();
  // 200 { ok: true, month } or { ok: false, error }: the answer's `ok` is the HTTP status's, so its error says which
  if (r.status !== 200) return String(r.error ?? 'unknown_code');
  return typeof r.error === 'string' && r.error ? r.error : 'ok';
}

export class TaoError extends Error {
  constructor(
    message: string,
    readonly kind: 'sign_in' | 'rate_limit' | 'quota' | 'refused' | 'unavailable' | 'empty' | 'cut',
  ) {
    super(message);
    this.name = 'TaoError';
  }
}

export interface TaoMessage {
  role: 'system' | 'user' | 'assistant';
  /** text, or text and a photo (a meal photo: lib/meal-photo.ts) */
  content: string | ContentPart[];
}

/** A new question's id: every request of the question carries it (X-Tao-Turn), so the question is counted once. */
export const newTurnId = (): string => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

/** What the model is told when its answer stopped at the output limit and is to be written on. */
const WRITE_ON = {
  en: '[Note: the answer above was cut off at the output limit. Continue from exactly where it stopped: do not repeat what is already written, add no opening words, and do not start again.]',
  zh: '［提示:上面的回答在输出上限处被截断了。请从截断处接着写下去:不要重复已写的内容,不要加开场白,也不要从头再来。］',
};

interface TaoRound {
  /** the answer this request wrote (thinking is not part of it) */
  answer: string;
  /** how the service said the reply ended; null when the stream broke off */
  finish: string | null;
}

/**
 * One request of a question, streamed: the plain chat call, sent to this site's Worker, which counts the question
 * and passes the call on to the relay (POST /api/chat). `thinking: false` asks for the least thinking the model
 * does (the relay's own switch for it), and none of it is sent back.
 */
async function* askTao(messages: TaoMessage[], ask: { thinking: boolean; turn: string }, signal: AbortSignal | undefined, lang: 'en' | 'zh'): AsyncGenerator<StreamDelta, TaoRound> {
  const say = (en: string, zh: string) => (lang === 'zh' ? zh : en);
  const user = account.me?.user;
  if (account.state !== 'in' || !user) throw new TaoError(say('Please sign in to your TaoChronos account first (You → Account).', '请先登录 TaoChronos 账户(「我」→ 账户)。'), 'sign_in');
  let response: Response;
  try {
    response = await doFetch(TAO_CHAT, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', 'X-Zixi-User': user, 'X-Tao-Turn': ask.turn },
      body: JSON.stringify({ model: TAO_MODEL, messages, stream: true, stream_options: { include_usage: true }, max_completion_tokens: MAX_OUTPUT_TOKENS, ...(ask.thinking ? {} : { thinking: { type: 'disabled' } }) }),
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') throw error;
    throw new TaoError(say('The TaoChronos model service could not be reached. Check your connection and try again.', '无法连接 TaoChronos 模型服务,请检查网络后重试。'), 'unavailable');
  }
  noteQuotaHeaders(response.headers);
  if (!response.ok || !response.body) {
    const detail = (await response.json().catch(() => null)) as { error?: { message?: string; type?: string } | string; quota?: unknown } | null;
    const type = typeof detail?.error === 'string' ? detail.error : (detail?.error?.type ?? '');
    if (response.status === 401 || type === 'sign_in') {
      void probeTao();
      throw new TaoError(say('Your TaoChronos sign-in has ended. Please sign in again (You → Account).', 'TaoChronos 登录已失效,请重新登录(「我」→ 账户)。'), 'sign_in');
    }
    // today's questions are used up: said plainly, with when they start again and how to have more
    if (response.status === 429 && type === 'zixi_quota') {
      noteQuota(detail?.quota);
      throw new TaoError(quotaSpent(detail?.quota && typeof detail.quota === 'object' ? (detail.quota as { limit: number | null; perReferral: number }) : null, lang), 'quota');
    }
    if (response.status === 429) {
      const retry = Number(response.headers.get('Retry-After')) || 0;
      throw new TaoError(
        say(`TaoChronos's usage limit was reached${retry ? `; try again in about ${Math.max(1, Math.ceil(retry / 60))} min` : ''}.`, `已达到 TaoChronos 的用量上限${retry ? `,约 ${Math.max(1, Math.ceil(retry / 60))} 分钟后可再试` : ''}。`),
        'rate_limit',
      );
    }
    const message = String((typeof detail?.error === 'object' ? detail?.error?.message : '') ?? '').slice(0, 200);
    throw new TaoError(say(`TaoChronos answered ${response.status}${message ? `: ${message}` : ''}.`, `TaoChronos 返回 ${response.status}${message ? `:${message}` : ''}。`), response.status >= 500 ? 'unavailable' : 'refused');
  }
  const reader = new StreamReader();
  const body = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let done = false;
  const read = function* (event: string): Generator<StreamDelta> {
    for (const line of event.split('\n')) {
      if (done || !line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') {
        done = true;
        return;
      }
      let parsed: { error?: { message?: string } } | null = null;
      try {
        parsed = JSON.parse(data) as { error?: { message?: string } };
      } catch {
        continue; // a heartbeat line
      }
      if (parsed?.error) throw new TaoError(String(parsed.error.message ?? say('The model service reported an error.', '模型服务报告了一个错误。')).slice(0, 300), 'unavailable');
      yield* reader.push(parsed);
    }
  };
  while (!done) {
    const { done: ended, value } = await body.read();
    if (ended) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let sep: number;
    while (!done && (sep = buffer.indexOf('\n\n')) !== -1) {
      const event = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      yield* read(event);
    }
  }
  if (!done && buffer.trim()) yield* read(buffer); // a last event without its blank line
  yield* reader.end();
  // a stream that stopped without saying it was finished, and before any answer: the connection broke
  if (!done && !reader.finish && !reader.answer.trim()) {
    throw new TaoError(say('The reply broke off before the answer began. Please try again.', '回复在正文开始之前就中断了,请重试。'), 'unavailable');
  }
  return { answer: reader.answer, finish: reader.finish };
}

/**
 * One answer from TaoChronos's default model, streamed.
 *
 * Tao-R1 thinks before it answers, and its thinking counts against the reply's output limit. Two things can then
 * go wrong, and neither is left as it is:
 *  - the reply is all thinking and no answer: it is asked once more with the least thinking the model does;
 *  - the answer stops at the limit: it is written on from where it stopped (MAX_CONTINUATIONS times at most).
 * A reply that still has no answer ends with an error that says so; it never ends as an empty answer. An answer
 * that is still cut off after that ends with an error too, so the turn is marked unfinished and can be continued.
 * Every request of the one question carries the same turn name, so the site and the relay count it as one
 * question. `turn`: the question's id, when it is one asked before (Continue, Retry), so that it is not counted
 * again today; a new one otherwise.
 */
export async function* streamTao(messages: TaoMessage[], signal?: AbortSignal, lang: 'en' | 'zh' = 'en', turn: string = newTurnId()): AsyncGenerator<StreamDelta> {
  const say = (en: string, zh: string) => (lang === 'zh' ? zh : en);
  const unfinished = say('The answer reached the output limit before it was finished. Use Continue to have it written on.', '回答在写完之前达到了输出上限。点「继续生成」可以接着写。');
  let written = '';
  let thinking = true;
  let continuations = 0;
  for (;;) {
    const asked: TaoMessage[] = written ? [...messages, { role: 'assistant', content: written }, { role: 'user', content: WRITE_ON[lang] }] : messages;
    const round = yield* askTao(asked, { thinking, turn }, signal, lang);
    written += round.answer;
    if (round.answer.trim()) {
      const cut = round.finish !== null && CUT_REASONS.has(round.finish);
      if (!cut) return;
      if (continuations >= MAX_CONTINUATIONS) throw new TaoError(unfinished, 'cut');
      continuations += 1;
      continue;
    }
    // this request wrote nothing
    if (round.finish !== 'content_filter' && thinking) {
      thinking = false;
      yield { notice: say('The model spent this reply on thinking. Asking again for the answer…', '模型这次只输出了思考过程,正在重新请求正文…') };
      continue;
    }
    // what was written before stands, and is marked as unfinished: it was cut off and could not be written on
    if (written.trim()) throw new TaoError(unfinished, 'cut');
    throw new TaoError(noAnswerMessage(round.finish, lang), 'empty');
  }
}

/** The account service's words for a refusal, in the interface language. */
const WORDS: Record<string, { en: string; zh: string }> = {
  email: { en: 'That email address does not look right.', zh: '邮箱地址的格式不对。' },
  turnstile: { en: 'The human check did not pass. Wait a moment and try again.', zh: '人机验证没有通过,请稍候重试。' },
  password: { en: 'The email or password is not right.', zh: '邮箱或密码不对。' },
  attempts: { en: 'Too many wrong passwords: password sign-in is paused for an hour. You can sign in with an email code instead.', zh: '密码错误的次数太多:一小时内不能再用密码登录。可以改用邮箱验证码登录。' },
  network: { en: 'Too many requests from this network. Please try again later.', zh: '这个网络的请求太频繁,请稍后再试。' },
  address: { en: 'Too many emails were sent to this address. Please try again later.', zh: '发往这个邮箱的邮件太多,请稍后再试。' },
  service: { en: "Today's verification emails have run out. Please try again tomorrow.", zh: '今天的验证邮件已发完,请明天再试。' },
  cooldown: { en: 'A code was just sent. Please wait before asking for another.', zh: '刚刚发过验证码,请稍等再重新发送。' },
  sends: { en: 'Enough emails were sent for this attempt. Please start again.', zh: '这次验证发的邮件已经够多了,请重新开始。' },
  code: { en: 'That code is not right.', zh: '验证码不对。' },
  expired: { en: 'The code has expired. Please send a new one.', zh: '验证码已过期,请重新发送。' },
  flow: { en: 'This verification is no longer valid. Please start again.', zh: '这次验证已失效,请重新开始。' },
  grant: { en: 'This step is no longer valid. Please start again.', zh: '这一步已失效,请重新开始。' },
  recovery: { en: 'That recovery code is not right.', zh: '恢复码不对。' },
  passkey_unknown: { en: 'This passkey does not belong to any account.', zh: '这个通行密钥不属于任何账户。' },
  passkey_user: { en: 'This passkey does not belong to any account.', zh: '这个通行密钥不属于任何账户。' },
  challenge: { en: 'The passkey check expired. Please try again.', zh: '这次通行密钥验证已失效,请重试。' },
  cancelled: { en: 'Cancelled.', zh: '已取消。' },
  session: { en: 'Your sign-in has ended. Please sign in again.', zh: '登录已失效,请重新登录。' },
  origin: { en: 'This site is not yet allowed to use TaoChronos accounts. Please open zixi.impf.ai, or tell the site owner.', zh: '本站点尚未获准使用 TaoChronos 账户。请从 zixi.impf.ai 打开,或联系站点管理员。' },
  unavailable: { en: 'The account service is unavailable for the moment. Please try again later.', zh: '账户服务暂时不可用,请稍后再试。' },
  accounts_off: { en: 'This site has no accounts.', zh: '这个网站没有账户。' },
};

export function taoSaid(r: TaoAnswer, lang: 'en' | 'zh'): string {
  const code = String(r.error ?? (r.status === 0 ? 'unavailable' : `HTTP ${r.status}`));
  const word = WORDS[code];
  const base = word ? word[lang] : lang === 'zh' ? `出错了(${code})。` : `Something went wrong (${code}).`;
  if (r.left !== null && r.left !== undefined && (code === 'password' || code === 'code')) return `${base} ${lang === 'zh' ? `还可以再试 ${r.left} 次。` : `${r.left} more ${Number(r.left) === 1 ? 'try' : 'tries'} left.`}`;
  if (r.retry) {
    const minutes = Math.max(1, Math.ceil(Number(r.retry) / 60));
    return `${base} ${lang === 'zh' ? `请 ${minutes} 分钟后再试。` : `Try again in ${minutes} min.`}`;
  }
  return base;
}
