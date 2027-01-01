/** The New Year wallet has its own catalogue, retry keys and balance. Only the server grants access. */
import { safeLink, type Checkout } from './count-pack.js';

export const READING_PRICES = [
  { readings: 1, price: '9.9' },
  { readings: 3, price: '19.9' },
  { readings: 5, price: '29.9' },
  { readings: 20, price: '99.9' },
] as const;

export type Picture = { qrImage: string } | { issue: 'timeout' | 'network' | 'http' | 'format' | 'size' | 'source' };
export type ReadingCheckout = Checkout & { qrImage?: string; picture?: Promise<Picture> };
export interface ReadingStatus {
  sale: boolean;
  remaining: number;
  total: number;
  options: { amount: number; price: string }[];
}
export interface ReadingIntent { requestId: string; amount: number; initialTotal: number; expiresAt?: number }

const count = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const prices = new Map<number, string>(READING_PRICES.map(p => [p.readings, p.price] as const));

export function readStatus(raw: unknown): ReadingStatus | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<ReadingStatus> & { canUse?: boolean };
  if (s.canUse === false || typeof s.sale !== 'boolean' || !count(s.total) || !count(s.remaining)
    || s.remaining > s.total || !Array.isArray(s.options) || s.options.length > prices.size) return null;
  const seen = new Set<number>();
  for (const p of s.options) {
    if (!p || !prices.has(p.amount) || seen.has(p.amount) || typeof p.price !== 'string'
      || ![prices.get(p.amount), prices.get(p.amount) + '0'].includes(p.price)) return null;
    seen.add(p.amount);
  }
  return { sale: s.sale && !!s.options.length, total: s.total, remaining: s.remaining, options: s.options };
}

const checkedImage = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length < 220_000 &&
    /^data:image\/(?:png|jpeg|gif|webp);base64,[a-zA-Z0-9+/]+=*$/.test(value) ? value : undefined;

type Reply = { data: unknown; picture?: Promise<Picture> };

// Keep the optional image off the critical path. Failure after the first frame
// never results in a second purchase request or a different mobile destination.
async function readCheckout(body: ReadableStream<Uint8Array>): Promise<Reply> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  const frame = async (max: number): Promise<unknown> => {
    while (!pending.includes('\n')) {
      const part = await reader.read();
      if (part.done || pending.length + part.value.length > 230_000) throw new Error('frame');
      pending += decoder.decode(part.value, { stream: true });
    }
    const end = pending.indexOf('\n');
    if (end > max) throw new Error('size');
    const data: unknown = JSON.parse(pending.slice(0, end));
    pending = pending.slice(end + 1);
    return data;
  };
  const close = () => { void reader.cancel().catch(() => undefined); };
  let data: unknown;
  try { data = await frame(8192); } catch (e) { close(); throw e; }
  const timeout = setTimeout(close, 16_000);
  const picture = frame(220_000).then((raw): Picture => {
    const record = raw as { qrImage?: unknown; issue?: string } | null;
    const qrImage = checkedImage(record?.qrImage);
    if (qrImage) return { qrImage };
    switch (record?.issue) {
      case 'network': case 'http': case 'timeout': case 'size': case 'source': return { issue: record.issue };
      default: return { issue: 'format' };
    }
  }).catch((): Picture => ({ issue: 'network' })).finally(() => { clearTimeout(timeout); close(); });
  return { data, picture };
}

async function request(user: string, signal: AbortSignal, order?: ReadingIntent) {
  if (!user || signal.aborted) throw new Error('session');
  const timer = new AbortController();
  const stop = () => timer.abort();
  signal.addEventListener('abort', stop);
  const timeout = setTimeout(stop, order ? 30_000 : 26_000);
  try {
    const res = await fetch('/api/pay/newyear/' + (order ? 'purchase' : 'status'), {
      method: order ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { 'X-Zixi-User': user, Accept: order ? 'application/x-ndjson, application/json' : 'application/json', ...(order && { 'Content-Type': 'application/json' }) },
      body: order ? JSON.stringify({ amount: order.amount, requestId: order.requestId }) : undefined,
      signal: timer.signal,
    });
    if (res.status !== 200) throw new Error(String(res.status));
    const result: Reply = order && res.body && res.headers.get('Content-Type')?.startsWith('application/x-ndjson')
      ? await readCheckout(res.body) : { data: await res.json() };
    if (signal.aborted || timer.signal.aborted) throw new Error('aborted');
    return result;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', stop);
  }
}

export async function readingStatus(user: string, signal: AbortSignal): Promise<ReadingStatus | null> {
  return readStatus((await request(user, signal).catch(() => null))?.data);
}

export async function purchaseReading(user: string, signal: AbortSignal, intent: ReadingIntent): Promise<ReadingCheckout> {
  if (!uuid.test(intent.requestId) || !prices.has(intent.amount)) throw new Error('intent');
  const { data, picture } = await request(user, signal, intent);
  const d = data as Partial<ReadingCheckout> | null;
  if (!d || !safeLink(d.purchaseUrl) || !safeLink(d.qrCode, true) || !count(d.expiresAt) || d.expiresAt <= Date.now()) throw new Error('invalid');
  const qrImage = checkedImage(d.qrImage);
  return { purchaseUrl: d.purchaseUrl, qrCode: d.qrCode, expiresAt: d.expiresAt, ...(qrImage && { qrImage }), ...(picture && { picture }) };
}

// Keep only an account-scoped retry ID and quantities, never payment links, profile data or a local grant.
export const intentKey = (user: string) => 'zixi.newyear.checkout.v1.' + user;
export function readingIntent(user: string): ReadingIntent | null {
  const d = JSON.parse(localStorage.getItem(intentKey(user)) ?? 'null') as ReadingIntent | null;
  if (!d) return null;
  if (!uuid.test(d.requestId) || !prices.has(d.amount) || !count(d.initialTotal)
    || (d.expiresAt !== undefined && !count(d.expiresAt))) throw new Error('intent');
  return { requestId: d.requestId, amount: d.amount, initialTotal: d.initialTotal, expiresAt: d.expiresAt };
}

export async function reserveReading(user: string, status: ReadingStatus, amount: number, retry?: string): Promise<ReadingIntent> {
  if (!status.sale || !status.options.some(p => p.amount === amount)) throw new Error('closed');
  return navigator.locks.request(intentKey(user), () => {
    const held = readingIntent(user);
    if (held) {
      if (held.requestId !== retry || held.amount !== amount || (held.expiresAt && held.expiresAt <= Date.now())
        || status.total !== held.initialTotal) throw new Error('check');
      return held;
    }
    if (retry) throw new Error('closed');
    const next = { requestId: crypto.randomUUID(), amount, initialTotal: status.total };
    localStorage.setItem(intentKey(user), JSON.stringify(next));
    if (readingIntent(user)?.requestId !== next.requestId) throw new Error('storage');
    return next;
  });
}

export async function updateIntent(user: string, id: string, expiresAt?: number) {
  return navigator.locks.request(intentKey(user), () => {
    const held = readingIntent(user);
    if (!held || held.requestId !== id) return false;
    if (expiresAt === undefined) localStorage.removeItem(intentKey(user));
    else localStorage.setItem(intentKey(user), JSON.stringify({ ...held, expiresAt }));
    return true;
  });
}
