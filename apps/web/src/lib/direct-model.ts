/**
 * Everyday questions, asked by the installed app itself (Android, iOS).
 *
 * In the app, a signed-in person's everyday questions — life and planning, a Tarot spread, a general food question
 * — go from the phone straight to ZiXi's model provider, not through the site's Worker and TaoChronos's relay. They
 * cost the site nothing and are not counted against the day's questions (the owner's choice, so that the cloud
 * carries less). Chart questions, anything that uses the person's own nutrition plan, medical questions and messages
 * that may be about self-harm still go to Tao-R1 through /api/chat: it has the knowledge base and the stronger
 * safeguards those need.
 *
 * What the provider needs (its address, the model, the key) the site gives the app after sign-in (GET /api/direct,
 * cloud/zixi/src/worker.ts). It is kept in this page's memory only — never in storage, never in a backup, never in
 * the hand-over to the site (lib/app-shell.ts) — and asked for again at every start, so that a key changed in
 * Cloudflare reaches every phone at its next start. A browser never asks for it: on the web every question goes
 * through /api/chat as before. The page and everything in it is the same as in a browser; only where the text of an
 * everyday answer comes from changes.
 */
import { useSyncExternalStore } from 'react';
import { carried } from '@ziwei/core';
import { SPREAD_LINE, type Route } from './agents.js';
import { streamDirect, type ModelMessage, type StreamDelta } from './ai-channel.js';
import { appKind } from './app-enter.js';

export interface DirectGrant {
  /** the provider's OpenAI-compatible address, https, without a trailing slash */
  base: string;
  model: string;
  /** the name its answers are shown under */
  label: string;
  key: string;
}

/** What marks an answer as asked from the phone, after the model's name: `MiniMax-M3 · Direct`. */
export const DIRECT_MARK = ' · Direct';
export const directLabel = (grant: Pick<DirectGrant, 'label'>): string => `${grant.label}${DIRECT_MARK}`;
export const isDirectLabel = (label: string | undefined): boolean => !!label && label.endsWith(DIRECT_MARK);

/** After the provider failed for a reason other than its key, the next questions go to Tao-R1 for this long. */
export const SET_ASIDE_MS = 10 * 60_000;

/**
 * Words that keep a question on Tao-R1 although the router (lib/agents.ts) did not mark it medical or a crisis:
 * the body, being unwell, care, and distress. The router's own lists only shape the prompt, so they stay as they
 * are; this list only decides where a question goes and errs towards Tao-R1 — a needless trip to Tao-R1 only
 * costs a counted question, a missed one would leave a health or distress question to the plainer path. Words in
 * Latin letters match at the start of a word, the others anywhere, as in the router.
 */
const KEEP_IN_CLOUD = [
  'pain', 'ache', 'headache', 'migraine', 'stomach', 'backache', 'toothache', 'cramp', 'hurt', 'sore', 'fever', 'cough', 'sick', 'ill([^a-z]|$)', 'illness', 'injur', 'bleed', 'blood', 'vomit', 'nause', 'dizz', 'faint', 'rash',
  'infect', 'flu([^a-z]|$)', 'covid', 'swell', 'swollen', 'lump', 'pill', 'tablet', 'antibiot', 'doctor', 'hospital', 'clinic', 'emergenc', 'a&e', 'polyclinic', 'gp([^a-z]|$)',
  'nurse', 'therap', 'psychiatr', 'depress', 'anxiety disorder', 'panic attack', 'eating disorder', 'anorexi', 'bulimi', 'overdose', 'no reason to live',
  'better off dead', "can't go on", 'cannot go on', 'hopeless', 'give up on life', 'harm myself', 'cut myself',
  '疼', '痛', '发烧', '发热', '咳', '病', '伤', '流血', '出血', '感冒', '流感', '新冠', '呕', '吐了', '恶心', '头晕', '眩晕', '晕倒', '昏', '皮疹', '过敏反应', '感染', '发炎', '炎症', '肿',
  '医', '诊所', '急诊', '护士', '挂号', '吃药', '服药', '抗生素', '抑郁', '焦虑症', '惊恐', '进食障碍', '厌食', '暴食', '催吐', '月经', '经期', '例假',
  '活着没意思', '活不下去', '撑不下去', '没有意义', '绝望', '解脱', '割腕', '跳楼', '安眠药', '伤害自己', '离开这个世界',
];
const keepInCloud = (text: string): boolean => {
  // a spread's card lines are the Tarot engine's words (宝剑三: 心痛与失望), not the person's
  // so are the lines a question brings from a New Year page
  const t = (carried(text)?.asked ?? text).split('\n').filter((line) => !SPREAD_LINE.test(line.trim())).join('\n').toLowerCase();
  return KEEP_IN_CLOUD.some((w) => (/^[\x00-\x7f]+$/.test(w) ? new RegExp(`(^|[^a-z])${w}`).test(t) : t.includes(w)));
};

/**
 * Whether a question may be answered from the phone: an everyday one. `personal`: the system prompt carries the
 * person's own nutrition plan (their profile, targets and today's log), which only Tao-R1 answers from. `text`:
 * the person's own words, checked once more for anything about health or distress (KEEP_IN_CLOUD).
 */
export function answeredByPhone(r: Route, personal: boolean, text: string): boolean {
  if (r.crisis || r.medical || r.mixesChartAndHealth) return false;
  if (keepInCloud(text)) return false;
  if (r.domain === 'life' || r.domain === 'tarot') return true;
  if (r.domain === 'nourish') return !personal;
  return false; // chart questions: Tao-R1
}

/** Only the site opened inside the installed app asks for the provider. */
export const directHere = (): boolean => appKind() === 'hosted';

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
let doFetch: Fetch = (input, init) => fetch(input, init);
/** Tests: the fetch the grant is asked with (null: the browser's). */
export function setDirectFetch(fn: Fetch | null): void {
  doFetch = fn ?? ((input, init) => fetch(input, init));
}
let now = (): number => Date.now();
export function setDirectClock(fn: (() => number) | null): void {
  now = fn ?? (() => Date.now());
}

interface State {
  grant: DirectGrant | null;
  /** whose grant it is */
  user: string | null;
  /** the provider is set aside until then (ms) */
  asideUntil: number;
}
let state: State = { grant: null, user: null, asideUntil: 0 };
let asking: { user: string; answer: Promise<DirectGrant | null> } | null = null;
const listeners = new Set<() => void>();
const set = (next: State) => {
  state = next;
  for (const fn of listeners) fn();
};

function grantOf(body: unknown): DirectGrant | null {
  const b = body as Partial<Record<keyof DirectGrant, unknown>> | null;
  if (!b || typeof b !== 'object') return null;
  const { base, model, label, key } = b;
  if (typeof base !== 'string' || typeof model !== 'string' || typeof label !== 'string' || typeof key !== 'string') return null;
  if (!model.trim() || !label.trim() || !key.trim() || key.length > 4096 || label.length > 80) return null;
  try {
    const u = new URL(base);
    if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) return null;
  } catch {
    return null;
  }
  return { base: base.replace(/\/+$/, ''), model: model.trim(), label: label.trim(), key: key.trim() };
}

/**
 * Ask the site for the provider, for this signed-in person (`user`: their account id). Kept for the page's life;
 * `force` asks again (the provider refused the key). null: the site has none for this page — a browser, the key
 * not set, signed out, or the site out of reach — and every question goes to Tao-R1.
 */
export function loadDirect(user: string, force = false, here: boolean = directHere()): Promise<DirectGrant | null> {
  if (!here) return Promise.resolve(null);
  if (!force && state.user === user && state.grant) return Promise.resolve(state.grant);
  if (asking && asking.user === user) return asking.answer;
  const ticket: { user: string; answer: Promise<DirectGrant | null> } = { user, answer: Promise.resolve(null) };
  asking = ticket;
  ticket.answer = (async (): Promise<DirectGrant | null> => {
    let grant: DirectGrant | null = null;
    try {
      const res = await doFetch('/api/direct', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json', 'X-Zixi-User': user } });
      if (res.ok) grant = grantOf(await res.json().catch(() => null));
    } catch {
      /* out of reach: Tao-R1 answers, and the next start asks again */
    }
    // signed out, or another person signed in, meanwhile: what came back is not this page's any more
    if (asking === ticket) {
      asking = null;
      set({ grant, user, asideUntil: grant && state.user === user ? state.asideUntil : 0 });
    }
    return grant;
  })();
  return ticket.answer;
}

/** Signed out (or another person signed in): the provider is forgotten with the session. */
export function forgetDirect(): void {
  asking = null;
  if (state.grant || state.user) set({ grant: null, user: null, asideUntil: 0 });
}

/** The provider, when the phone may ask it now; null otherwise. */
export function directNow(): DirectGrant | null {
  return state.grant && now() >= state.asideUntil ? state.grant : null;
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const snapshot = () => state;
/** The provider for the components: null while there is none, or while it is set aside. */
export function useDirect(): DirectGrant | null {
  const s = useSyncExternalStore(subscribe, snapshot, snapshot);
  return s.grant && now() >= s.asideUntil ? s.grant : null;
}

const isAbort = (error: unknown): boolean => (error as { name?: string } | null)?.name === 'AbortError';
const statusOf = (error: unknown): number => Number((error as { status?: unknown } | null)?.status) || 0;

/**
 * One everyday answer, asked of the provider from the phone and streamed. A key the provider refuses (401, 403) is
 * asked for again once — it was changed in Cloudflare since this start — and the question asked again with it. Any
 * other failure before the answer began sets the provider aside for a while (SET_ASIDE_MS): the next questions, and
 * Retry, go to Tao-R1.
 */
export async function* streamPhone(messages: readonly ModelMessage[], signal: AbortSignal | undefined, lang: 'en' | 'zh'): AsyncGenerator<StreamDelta> {
  const say = (en: string, zh: string) => (lang === 'zh' ? zh : en);
  let grant = state.grant;
  const user = state.user;
  for (let attempt = 0; ; attempt++) {
    if (!grant) throw new Error(say('Answering from the phone is not available right now. Use Retry to have Tao-R1 answer.', '手机直连暂时不可用。点「重试」改由 Tao-R1 回答。'));
    let wrote = false;
    try {
      for await (const delta of streamDirect({ label: grant.label, baseUrl: grant.base, model: grant.model, apiKey: grant.key }, messages, signal, lang)) {
        if (delta.text) wrote = true;
        yield delta;
      }
      return;
    } catch (error) {
      if (isAbort(error)) throw error;
      const status = statusOf(error);
      if (!wrote && attempt === 0 && (status === 401 || status === 403) && user) {
        grant = await loadDirect(user, true, true); // a grant is only ever had inside the app
        continue;
      }
      if (!wrote && state.grant) set({ ...state, asideUntil: now() + SET_ASIDE_MS });
      if (wrote) throw error; // what was written stands; Continue writes on
      throw new Error(
        say(
          `${grant.label} could not be reached from the phone${status ? ` (${status})` : ''}. Use Retry to have Tao-R1 answer; the next questions go to Tao-R1 for a while.`,
          `手机直连 ${grant.label} 没有成功${status ? `(${status})` : ''}。点「重试」改由 Tao-R1 回答;接下来一段时间的问题也先交给 Tao-R1。`,
        ),
      );
    }
  }
}
