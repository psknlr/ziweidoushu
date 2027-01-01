/** The New Year wallet has its own catalogue, retry keys and balance. Only the server grants access. */
import { safeLink, type Checkout } from './count-pack.js';

export const READING_PRICES = [
  { readings: 1, price: '9.9' },
  { readings: 3, price: '19.9' },
  { readings: 5, price: '29.9' },
  { readings: 20, price: '99.9' },
] as const;

export type ReadingCheckout = Checkout & { qrImage?: string };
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

async function request(user: string, signal: AbortSignal, order?: ReadingIntent) {
  if (!user || signal.aborted) throw new Error('session');
  const timer = new AbortController();
  const stop = () => timer.abort();
  signal.addEventListener('abort', stop);
  const timeout = setTimeout(stop, order ? 30_000 : 26_000);
  try {
    const res = await fetch('/api/pay/newyear/' + (order ? 'purchase' : 'status'), {
      method: order ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { 'X-Zixi-User': user, Accept: 'application/json', ...(order && { 'Content-Type': 'application/json' }) },
      body: order ? JSON.stringify({ amount: order.amount, requestId: order.requestId }) : undefined,
      signal: timer.signal,
    });
    if (res.status !== 200) throw new Error(String(res.status));
    const data: unknown = await res.json();
    if (signal.aborted || timer.signal.aborted) throw new Error('aborted');
    return data;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', stop);
  }
}

export async function readingStatus(user: string, signal: AbortSignal): Promise<ReadingStatus | null> {
  return readStatus(await request(user, signal).catch(() => null));
}

export async function purchaseReading(user: string, signal: AbortSignal, intent: ReadingIntent): Promise<ReadingCheckout> {
  if (!uuid.test(intent.requestId) || !prices.has(intent.amount)) throw new Error('intent');
  const d = await request(user, signal, intent) as Partial<ReadingCheckout> | null;
  if (!d || !safeLink(d.purchaseUrl) || !safeLink(d.qrCode, true) || !count(d.expiresAt) || d.expiresAt <= Date.now()) throw new Error('invalid');
  const qrImage = typeof d.qrImage === 'string' && d.qrImage.length < 220_000 &&
    /^data:image\/(?:png|jpeg|gif|webp);base64,[a-zA-Z0-9+/]+=*$/.test(d.qrImage) ? d.qrImage : null;
  return { purchaseUrl: d.purchaseUrl, qrCode: d.qrCode, expiresAt: d.expiresAt, ...(qrImage && { qrImage }) };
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
