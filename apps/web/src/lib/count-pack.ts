/** ZiXi web checkout. Only an opaque SKU and a retry key leave the page. */
export interface PackOption { skuId: string; name: string; price: string; amount: number }
export interface PackCatalog { productName: string; status: string; sale: boolean; options: PackOption[]; inspection?: string; inspectOthers?: boolean }
export interface Balance { remaining: number; used: number; total: number; asOf: string }
export interface Checkout { purchaseUrl: string; qrCode: string; expiresAt: number }
export interface Inspection {
  alias: string; name: string; status: string; mode: string; unit: string;
  remaining: number | null; options: { price: string; amount: number }[];
}
export interface Intent { requestId: string; skuId: string; initialTotal: number; amount: number; expiresAt?: number }

/**
 * The five packs as announced, shown while checkout is not open. What is on sale, and its price, is only ever the
 * catalogue's (cloud/zixi/wrangler.toml: ZIXI_PAY_TIERS; a test holds the two together).
 */
export const PACK_TIERS = [
  { amount: 5, price: '9.9' }, { amount: 20, price: '19.9' }, { amount: 35, price: '29.9' }, { amount: 75, price: '59.9' }, { amount: 120, price: '100' },
] as const;

export class PackError extends Error {}

type Data = Record<string, unknown>;
const object = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const string = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

function option(v: unknown): v is PackOption {
  return object(v) && string(v.skuId) && string(v.name) && count(v.amount) && v.amount > 0
    && string(v.price) && /^\d+(?:\.\d+)?$/.test(v.price);
}

// Validate destinations without re-encoding either opaque URL or extracting Alipay tokens.
export function safeLink(value: unknown, image = false): value is string {
  if (!string(value) || /[\s\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.port) return false;
    if (image) return url.protocol === 'https:' && url.hostname === 'mobilecodec.alipay.com';
    return (url.protocol === 'alipays:' && url.hostname === 'platformapi' && url.pathname === '/startapp')
      || (url.protocol === 'https:' && /(^|\.)alipay\.com$/.test(url.hostname));
  } catch { return false; }
}

export function packClient(user: string, lifetime: AbortSignal) {
  async function ask(action: 'catalog' | 'quota' | 'purchase' | 'inspect-products', intent?: Intent): Promise<Data> {
    const timeout = new AbortController();
    const cancel = () => timeout.abort();
    if (lifetime.aborted) throw new PackError('aborted');
    lifetime.addEventListener('abort', cancel);
    const timer = setTimeout(cancel, 16_000);
    try {
      const res = await fetch('/api/pay/' + action, {
        method: intent ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
        headers: { Accept: 'application/json', 'X-Zixi-User': user, ...(intent && { 'Content-Type': 'application/json' }) },
        body: intent ? JSON.stringify({ skuId: intent.skuId, requestId: intent.requestId }) : undefined,
        signal: timeout.signal,
      });
      const data: unknown = await res.json().catch(() => null);
      const error = object(data) ? data.error : undefined;
      if (res.status === 401 || (res.status === 409 && error === 'user')) throw new PackError('session');
      if (res.status === 404 && action === 'catalog') throw new PackError('off');
      if (res.status === 409 && (error === 'expired' || error === 'sku_unavailable' || error === 'unavailable')) {
        throw new PackError('unavailable');
      }
      if (!intent && res.status === 503 && object(data) && typeof data.inspection === 'string' &&
          /^[A-Za-z0-9._-]{1,80}$/.test(data.inspection)) throw new PackError('inspect:' + data.inspection);
      if (res.status !== 200 || !object(data)) throw new PackError('retry');
      return data;
    } finally {
      lifetime.removeEventListener('abort', cancel);
      clearTimeout(timer);
    }
  }
  return {
    async catalog(): Promise<PackCatalog> {
      const c = await ask('catalog');
      if (typeof c.productName !== 'string' || typeof c.status !== 'string' || typeof c.sale !== 'boolean'
        || !Array.isArray(c.options) || !c.options.every(option)) throw new PackError('invalid');
      return { productName: c.productName, status: c.status, sale: c.inspect !== true && c.sale && c.status === 'ENABLED',
        options: c.options, ...(c.inspect === true && {
          inspection: [c.status, c.billingMode, c.quotaUnit].filter(string).join(' · '),
          inspectOthers: c.inspectOthers === true,
        }) };
    },
    async inspectProducts(): Promise<Inspection[]> {
      const { products } = await ask('inspect-products');
      if (!Array.isArray(products) || !products.length || products.length > 4) throw new PackError('invalid');
      return products.map((row: unknown, i) => {
        if (!object(row) || row.alias !== 'ABCD'[i] || typeof row.alias !== 'string' || typeof row.name !== 'string'
          || !string(row.status) || typeof row.mode !== 'string' || typeof row.unit !== 'string'
          || !(row.remaining === null || count(row.remaining)) || !Array.isArray(row.options)) throw new PackError('invalid');
        const options = row.options.map((v: unknown) => {
          if (!object(v) || !count(v.amount) || !v.amount || !string(v.price) || !/^\d+(?:\.\d+)?$/.test(v.price)) throw new PackError('invalid');
          return { amount: v.amount, price: v.price };
        });
        return { alias: row.alias, name: row.name, status: row.status, mode: row.mode, unit: row.unit, remaining: row.remaining, options };
      });
    },
    async quota(): Promise<Balance> {
      const b = await ask('quota');
      if (!count(b.total) || !count(b.used) || !count(b.remaining) || !string(b.asOf)) throw new PackError('invalid');
      return { total: b.total, used: b.used, remaining: b.remaining, asOf: b.asOf };
    },
    async purchase(intent: Intent): Promise<Checkout> {
      const c = await ask('purchase', intent);
      if (!safeLink(c.purchaseUrl) || !safeLink(c.qrCode, true) || !count(c.expiresAt)) throw new PackError('invalid');
      if (c.expiresAt <= Date.now()) throw new PackError('unavailable');
      return { purchaseUrl: c.purchaseUrl, qrCode: c.qrCode, expiresAt: c.expiresAt };
    },
  };
}

// Recover the same intent after a reload. Never store the QR, payment token or a grant.
export function pendingPack(user: string, next?: Intent | null): Intent | null {
  const key = 'zixi.pack.v1.' + user;
  try {
    if (next === null) sessionStorage.removeItem(key);
    else if (next) {
      const { requestId, skuId, amount, initialTotal, expiresAt } = next;
      sessionStorage.setItem(key, JSON.stringify({ requestId, skuId, amount, initialTotal, expiresAt }));
    } else {
      const p: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null');
      if (object(p) && string(p.requestId) && /^[\da-f-]{36}$/i.test(p.requestId) && string(p.skuId)
        && count(p.initialTotal) && count(p.amount) && p.amount > 0 && (p.expiresAt === undefined || count(p.expiresAt))) {
        return { requestId: p.requestId, skuId: p.skuId, initialTotal: p.initialTotal, amount: p.amount, expiresAt: p.expiresAt };
      }
    }
  } catch { /* Storage is optional. The server decides all balances and grants. */ }
  return null;
}
