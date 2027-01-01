/** One independent paid-reading wallet per ZixiNewYear object. Alipay holds every balance.
 * No public endpoint for consumption, no client-chosen product, SKU, buyer, refund or settlement.
 */
import { callAlipay, GatewayError, type AlipayAction } from './alipay.js';
import { catalogue, CountLedger, type PackConfig, type PackEnv } from './count-pack.js';
import type { Sql } from './history.js';
import type { Fetcher } from './worker.js';

const tiers = [
  { amount: 1, price: '9.9' }, { amount: 3, price: '19.9' },
  { amount: 5, price: '29.9' }, { amount: 20, price: '99.9' },
];
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const userId = /^usr_[a-z0-9]{26}$/;
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const off = () => reply({ error: 'pay_off' }, 404);
const down = () => reply({ error: 'pay_unconfirmed' }, 503);
type Data = Record<string, unknown>;
type Provider = (cfg: PackConfig, action: AlipayAction, biz: Data) => Promise<Data>;
type Resolution = 'ok' | 'pending' | 'failed';
type Intent = { requestId: string; amount: number };

// Retry only reads and the already-journalled link request. A purchase retry uses
// the exact same beneficiary, SKU, callback and out_request_no. Never retry a debit.
export async function reliableCall(provider: Provider, cfg: PackConfig, action: AlipayAction, biz: Data): Promise<Data> {
  const link = action === 'purchase.create' && typeof biz.out_request_no === 'string';
  if (!(link || action === 'charge.query' || action === 'quota.query')) return provider(cfg, action, biz);
  try {
    const r = await provider(cfg, action, biz);
    if (r.code !== '20000' && !(link && r.sub_code === 'NOW_PAY_PURCHASE_LINK_CREATING')) return r;
  } catch (e) {
    if (!(e instanceof GatewayError) || !/^(?:timeout|network|http_(?:408|502|503|504|500))$/.test(e.stage)) throw e;
  }
  await new Promise<void>(resolve => setTimeout(resolve, 220 + Math.floor(Math.random() * 180)));
  return provider(cfg, action, biz);
}

export async function readingConfig(env: PackEnv): Promise<PackConfig[] | null> {
  const { ZIXI_NY_PAY_MODE: mode, ALIPAY_APP_ID, ALIPAY_PUBLIC_KEY, ALIPAY_PRIVATE_KEY } = env;
  if ((mode !== 'live' && mode !== 'drain') || !ALIPAY_APP_ID || !ALIPAY_PUBLIC_KEY || !ALIPAY_PRIVATE_KEY) return null;
  // A single, separately authorized set of encrypted products. A changed product, different
  // ordering or a re-enabled TaoChronos wallet must fail closed. No deployment contains an ID.
  if (env.ZIXI_PAY_MODE !== 'inspect' || !env.ZIXI_NY_SET_SHA256 || !env.ZIXI_PAY_PRODUCT_ID) return null;
  const extra = env.ZIXI_NY_INSPECT_PRODUCTS?.split(',').map(id => id.trim());
  if (extra?.length !== 3) return null;
  const ids = [extra[2]!, extra[1]!, env.ZIXI_PAY_PRODUCT_ID, extra[0]!];
  if (new Set(ids).size !== tiers.length || ids.some(id => !/^DIRECT_[a-f0-9]{32}$/.test(id))) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ids.join(',')));
  if (Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') !== env.ZIXI_NY_SET_SHA256) return null;
  return tiers.map((tier, i) => ({
    mode, ALIPAY_APP_ID, ALIPAY_PRIVATE_KEY, ALIPAY_PUBLIC_KEY, newYear: true, tiers: [tier], outProductId: ids[i]!,
  }));
}

/** This object shares no database or handler with pack:<user>. All four ledgers use a common
 * unique key per operation, so replay cannot fall through to a second product, even after restart.
 * NewYearJobs owns the wake-up for unfinished consumption, including after a lost response.
 */
export class ReadingWallet {
  private readonly entries;
  private activeBuy?: { id: string; amount: number; work: Promise<{ body: Data; status: number }> };
  private inStatus?: Promise<Response>;
  private activeUse?: { id: string; work: Promise<Resolution> };
  private since = 0;
  private hits = 0;

  constructor(private readonly sql: Sql, configs: PackConfig[], schedule: (due: number) => Promise<void>, provider: Provider = callAlipay) {
    this.entries = configs.map(cfg => {
      const call = (action: AlipayAction, biz: Data) => reliableCall(provider, cfg, action, biz);
      // Only cache a positive display option. Purchases always query Alipay afresh.
      let displayUntil = 0;
      const options = async () => {
        if (cfg.mode !== 'live') return [];
        if (Date.now() < displayUntil) return cfg.tiers;
        try {
          if ((await catalogue(call, cfg)).sale) {
            displayUntil = Date.now() + 30_000;
            return cfg.tiers;
          }
        } catch { /* unconfirmed tiers are excluded, never advertised as verified */ }
        return [];
      };
      return { cfg, options, ledger: new CountLedger(sql, cfg, call, schedule) };
    });
  }

  private async balances(user: string) {
    return Promise.all(this.entries.map(async ({ ledger }) => {
      const { body, status } = await ledger.run('quota', user);
      if (status !== 200 || typeof body.remaining !== 'number' || typeof body.total !== 'number') throw new Error('quota');
      return { remaining: body.remaining, total: body.total };
    }));
  }

  async canPay(user: string): Promise<boolean> {
    return userId.test(user) && (await this.balances(user)).some(q => q.remaining > 0);
  }

  private async status(user: string) {
    const balances = await this.balances(user);
    const total = balances.reduce((n, q) => n + q.total, 0);
    const remaining = balances.reduce((n, q) => n + q.remaining, 0);
    const options = (await Promise.all(this.entries.map(entry => entry.options()))).flat();
    return reply({ total, remaining, options, sale: options.length > 0 });
  }

  private async order(user: string, { requestId, amount }: Intent) {
    const entry = this.entries.find(e => e.cfg.tiers[0]!.amount === amount);
    if (!entry || entry.cfg.mode !== 'live') return { status: 409, body: { error: 'unavailable' } };
    const prior = this.bound('p:' + requestId);
    if (prior && prior !== entry.cfg.outProductId) return { status: 409, body: { error: 'conflict' } };
    return entry.ledger.run('purchase', user, { requestId });
  }

  async handle(user: string, intent?: Intent): Promise<Response> {
    if (!userId.test(user)) return off();
    if (Date.now() - this.since > 60000) { this.since = Date.now(); this.hits = 0; }
    if (++this.hits > 20) return reply({ error: 'rate_limited' }, 429);
    try {
      if (!intent) {
        // The Durable Object is scoped to one authenticated user. Never retain a balance.
        const op = this.inStatus ??= this.status(user);
        try { return (await op).clone(); }
        finally { if (op === this.inStatus) this.inStatus = undefined; }
      }
      const { amount, requestId: id } = intent;
      if (!uuid.test(id) || !tiers.some(t => t.amount === amount)) return reply({ error: 'fields' }, 400);
      if (this.activeBuy && (this.activeBuy.amount !== amount || this.activeBuy.id !== id)) return reply({ error: 'conflict' }, 409);
      const op = this.activeBuy ??= { amount, id, work: this.order(user, intent) };
      try {
        const { body, status } = await op.work;
        return reply(body, status);
      } finally { if (this.activeBuy === op) this.activeBuy = undefined; }
    } catch { return down(); }
  }

  private bound(id: string): string | undefined {
    const row = this.sql.exec('SELECT args FROM pack_ops WHERE id=?', id).toArray()[0];
    if (!row) return undefined;
    const product = (JSON.parse(String(row.args)) as Data).out_product_id;
    if (typeof product !== 'string' || !product) throw new Error('binding');
    return product;
  }

  /** Called only for an immutable, validated, stored and locked reading result. */
  async consume(user: string, id: string): Promise<Resolution> {
    if (!uuid.test(id) || !userId.test(user)) return 'pending';
    if (this.activeUse && this.activeUse.id !== id) return 'pending';
    const op = this.activeUse ??= { id, work: this.consumeOnce(user, id) };
    try { return await op.work; } catch { return 'pending'; }
    finally { if (this.activeUse === op) this.activeUse = undefined; }
  }

  private async consumeOnce(user: string, id: string): Promise<Resolution> {
    const requestId = 'ny27_' + id;
    const product = this.bound('c:' + requestId);
    // Never choose another balance if verification was attempted. Recover using the original request number.
    const entry = product ? this.entries.find(e => e.cfg.outProductId === product)
      : this.entries[(await this.balances(user)).findIndex(q => q.remaining > 0)];
    if (!entry) return product ? 'pending' : 'failed';
    const r = product ? await entry.ledger.run('refresh', user, { requestId })
      : await entry.ledger.run('redeem', user, { requestId, reason: '紫析 2027 新年运势深度解读 1 次' });
    if (r.status === 402 && r.body.error === 'insufficient') return 'failed';
    if (r.status !== 200) return 'pending';
    if (r.body.state === 'succeeded' && r.body.consumed === 1) return 'ok';
    return r.body.state === 'failed' || r.body.state === 'insufficient' ? 'failed' : 'pending';
  }
}

/** Called after fresh account, origin, site, campaign and report checks. */
export async function publicReadingPay(request: Request, store: Fetcher, user: string, live: boolean): Promise<Response> {
  const url = new URL(request.url);
  const buy = url.pathname === '/api/pay/newyear/purchase';
  if (!userId.test(user) || (!buy && url.pathname !== '/api/pay/newyear/status')) return off();
  if (url.search) return reply({ error: 'fields' }, 400);
  if (request.method !== (buy ? 'POST' : 'GET')) return reply({ error: 'method' }, 405);
  let intent: Intent | undefined;
  if (buy) {
    if (!live) return off();
    if (request.headers.get('Origin') !== url.origin) return reply({ error: 'origin' }, 403);
    if (request.headers.get('Content-Type')?.split(';')[0]?.trim() !== 'application/json') return reply({ error: 'type' }, 415);
    if (!request.body) return reply({ error: 'body' }, 400);
    try {
      const reader = request.body.getReader();
      const bytes = new Uint8Array(1024);
      let n = 0;
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        if (part.value.length + n > bytes.length) { await reader.cancel(); return reply({ error: 'too_large' }, 413); }
        bytes.set(part.value, n);
        n += part.value.length;
      }
      const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, n))) as Data;
      if (!value || Object.keys(value).sort().join(',') !== 'amount,requestId' ||
          typeof value.requestId !== 'string' || !uuid.test(value.requestId) || typeof value.amount !== 'number' ||
          !tiers.some(t => t.amount === value.amount)) return reply({ error: 'fields' }, 400);
      intent = { requestId: value.requestId, amount: value.amount };
    } catch { return reply({ error: 'body' }, 400); }
  }
  try {
    return await store.fetch(new Request('https://newyear.internal/wallet', {
      method: 'POST', body: JSON.stringify({ user, intent }), headers: { 'Content-Type': 'application/json' },
    }));
  } catch { return down(); }
}
