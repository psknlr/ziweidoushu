/**
 * ZiXi owns the session and delivery. Alipay owns the balance. HTTP clients can only
 * see the catalogue, ask for a purchase link and read their own count.
 * https://aipay.alipay.com/docs/vibe-pay/nowpay/direct/nowpay-direct.html
 */
import { callAlipay, GatewayError, type AlipayAction, type AlipayConfig } from './alipay.js';
import type { Sql } from './history.js';
import type { ObjectNamespace, Person } from './worker.js';

export interface PackEnv extends Partial<AlipayConfig> {
  PAYMENTS?: ObjectNamespace;
  ZIXI_PAY_PRODUCT_ID?: string;
  /** Absent = off. inspect = one read-only account. drain = no new sales. */
  ZIXI_PAY_MODE?: string;
  ZIXI_PAY_TEST_USER?: string;
  /** TaoChronos points: a product of its own, counted in points, never one of the New Year four. Without it nothing is sold.
   * TAO_POINTS_MODE (wrangler.toml [vars]) is live or drain; TAO_POINTS_TOPUP is the one top-up, as points:price in CNY. */
  TAO_POINTS_PRODUCT_ID?: string;
  TAO_POINTS_MODE?: string;
  TAO_POINTS_TOPUP?: string;
  ZIXI_NY_INSPECT_PRODUCTS?: string; // protected list, read-only unless the entire set is pinned separately
  /** Distinct, deliberately configured New Year product bindings. Never inherit the TaoChronos switch. */
  ZIXI_NY_PAY_MODE?: string;
  ZIXI_NY_SET_SHA256?: string;
  /** The packs on offer, as questions:price in CNY (wrangler.toml [vars]). Alipay's product must agree with each. */
  ZIXI_PAY_TIERS?: string;
}

/** A pack of TaoChronos questions: how many, for how much (a decimal string, CNY). */
export interface PackTier { amount: number; price: string }

/** 9.9, 9.90 and 09.9 are one price; anything that is not a price is none. */
export function samePrice(a: string, b: string): boolean {
  const plain = (s: string): string | null => {
    const m = /^(\d{1,9})(?:\.(\d{1,8}))?$/.exec(s.trim());
    return m ? `${Number(m[1])}.${(m[2] ?? '').replace(/0+$/, '')}` : null;
  };
  const x = plain(a);
  return x !== null && x === plain(b);
}

/** The tiers a deploy names; null when they are missing or any is not one, and then nothing is sold. */
export function packTiers(value: string | undefined): PackTier[] | null {
  const tiers = (value ?? '').split(',').map((part) => /^\s*(\d{1,6})\s*:\s*(\d{1,7}(?:\.\d{1,2})?)\s*$/.exec(part));
  if (tiers.some((t) => !t || !Number(t[1]) || !Number(t[2]))) return null;
  const out = tiers.map((t) => ({ amount: Number(t![1]), price: t![2]! }));
  return new Set(out.map((t) => t.amount)).size === out.length ? out : null;
}

type RecordData = Record<string, unknown>;
type Mode = 'inspect' | 'live' | 'drain';
export interface PackConfig extends AlipayConfig {
  outProductId: string;
  mode: Mode;
  tiers: PackTier[];
  newYear?: boolean;
  /** Absent = COUNT, one use at a time. POINT: the relay names how many points an answer costs. */
  unit?: 'POINT';
}
type Call = (action: AlipayAction, biz: RecordData) => Promise<RecordData>;
type Provider = (cfg: PackConfig, action: AlipayAction, biz: RecordData) => Promise<RecordData>;
const unitOf = (cfg: PackConfig) => cfg.unit ?? 'COUNT';
/** The most one answer may cost, whatever a caller asks for. */
const MOST_POINTS = 1000;
/** Where Alipay sends a person who topped up on TaoChronos. */
const TAOCHRONOS = 'https://chat.impf.ai/?points=return';
const CALLBACK = 'https://zixi.impf.ai/?view=you&zixi_pay=return';
const USER = /^usr_[0-9a-z]{26}$/;
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const DELIVERY = /^[A-Za-z0-9_-]{1,96}$/;
const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 99999999;
const str = (s: unknown, n: number): s is string => typeof s === 'string' && s.trim().length > 0 && s.length <= n;
const obj = (o: unknown): o is RecordData => !!o && typeof o === 'object' && !Array.isArray(o);
const validTime = (s: unknown): number => typeof s === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(s)
  ? Date.parse(s.replace(' ', 'T') + '+08:00') : NaN;

export function packConfig(env: PackEnv): PackConfig | null {
  const { ZIXI_PAY_MODE: mode, ZIXI_PAY_PRODUCT_ID: outProductId, ALIPAY_APP_ID, ALIPAY_PRIVATE_KEY, ALIPAY_PUBLIC_KEY } = env;
  if (mode !== 'inspect' && mode !== 'live' && mode !== 'drain') return null;
  if (!str(outProductId, 128) || !/^[\w-]+$/.test(outProductId) || !ALIPAY_APP_ID || !ALIPAY_PRIVATE_KEY || !ALIPAY_PUBLIC_KEY) return null;
  // A product serving readings must never also settle a TaoChronos question.
  if (mode !== 'inspect' && env.ZIXI_NY_SET_SHA256) return null;
  const tiers = packTiers(env.ZIXI_PAY_TIERS);
  if (!tiers) return null;
  return { mode, outProductId, tiers, ALIPAY_APP_ID, ALIPAY_PRIVATE_KEY, ALIPAY_PUBLIC_KEY };
}

/** TaoChronos's points, on the merchant account the New Year readings are sold with. Off unless its product is its own. */
export function pointsConfig(env: PackEnv): PackConfig | null {
  const { ALIPAY_APP_ID, ALIPAY_PRIVATE_KEY, ALIPAY_PUBLIC_KEY, TAO_POINTS_MODE: mode } = env;
  const outProductId = env.TAO_POINTS_PRODUCT_ID?.trim();
  if ((mode !== 'live' && mode !== 'drain') || !ALIPAY_APP_ID || !ALIPAY_PRIVATE_KEY || !ALIPAY_PUBLIC_KEY) return null;
  if (!str(outProductId, 128) || !/^[\w-]+$/.test(outProductId)) return null;
  const readings = [env.ZIXI_PAY_PRODUCT_ID, ...(env.ZIXI_NY_INSPECT_PRODUCTS ?? '').split(',')].map((id) => id?.trim());
  if (readings.includes(outProductId)) return null;
  const tiers = packTiers(env.TAO_POINTS_TOPUP);
  // One amount to a product, as the readings have it: what Alipay granted in all then also says how often a person topped up.
  return tiers?.length !== 1 ? null : { mode, outProductId, tiers, unit: 'POINT', ALIPAY_APP_ID, ALIPAY_PRIVATE_KEY, ALIPAY_PUBLIC_KEY };
}

// Retry only reads and the already-journalled link request. A purchase retry uses
// the exact same beneficiary, SKU, callback and out_request_no. Never retry a debit.
export async function reliableCall(provider: Provider, cfg: PackConfig, action: AlipayAction, biz: RecordData): Promise<RecordData> {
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

type Reply = { status: number; body: RecordData };
const ok = (body: RecordData): Reply => ({ status: 200, body });
const fail = (error: string, status = 409): Reply => ({ status, body: { error } });
const json = ({ status, body }: Reply) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const unavailable = () => fail('pay_unconfirmed', 503);
const disabled = () => fail('pay_off', 404);

// This is called only after verification. Never forward a message, URL, identifier or raw body.
function businessFailure(r: RecordData, fallback: string) {
  if (typeof r.code !== 'string' || !/^\d{5}$/.test(r.code) || r.code === '10000') return new GatewayError(fallback);
  const sub = typeof r.sub_code === 'string' && /^(?:isv[.][a-z-]{1,48}|isp[.][a-z-]{1,48}|NOW_PAY_[A-Z_]{1,48})$/.test(r.sub_code)
    ? '_' + r.sub_code : '';
  return new GatewayError('gateway_' + r.code + sub);
}

export async function catalogue(call: Call, cfg: PackConfig) {
  const r = await call('charge.query', { out_product_id: cfg.outProductId });
  if (r.code !== '10000' || !str(r.capability_status, 32)) throw businessFailure(r, 'catalog_fields');
  const options: { skuId: string; name: string; amount: number; price: string }[] = [];
  const isCount = r.billing_mode === 'QUANTITY' && r.quota_unit === unitOf(cfg);
  if (isCount && Array.isArray(r.charging_options)) {
    for (const o of r.charging_options as unknown[]) {
      if (!obj(o) || !str(o.sku_id, 32) || !str(o.display_name, 128) || !str(o.price, 32) ||
          !/^\d+(?:\.\d+)?$/.test(o.price) || !count(o.quota_amount) || !o.quota_amount) continue;
      if (options.some((x) => x.skuId === o.sku_id)) throw new Error('ambiguous sku');
      options.push({ skuId: o.sku_id, name: o.display_name, price: o.price, amount: o.quota_amount });
    }
  }
  // Alipay's product is the offer; the deploy's tiers are what it must be. An option that is not one of them (another
  // number, another price, the same tier twice) is never shown for sale, and what is missing is told to the inspector.
  const offered = cfg.tiers.flatMap((t) => {
    const same = options.filter((o) => o.amount === t.amount && samePrice(o.price, t.price));
    return same.length === 1 ? same : [];
  });
  const missing = cfg.tiers.filter((t) => !offered.some((o) => o.amount === t.amount));
  const unexpected = options.filter((o) => !offered.includes(o));
  const sale = cfg.mode === 'live' && r.capability_status === 'ENABLED' && isCount && offered.length > 0 &&
    (!(cfg.newYear || cfg.unit) || (Array.isArray(r.charging_options) && r.charging_options.length === 1 && offered.length === 1));
  // management_url and product_icon_url are never passed to the browser.
  return { productName: str(r.product_name, 32) ? r.product_name : '', status: r.capability_status,
    inspect: cfg.mode === 'inspect', billingMode: r.billing_mode, quotaUnit: r.quota_unit, sale, options: sale ? offered : cfg.mode === 'inspect' ? options : [],
    ...(cfg.mode === 'inspect' ? { missing, unexpected: unexpected.map((o) => o.skuId) } : {}) };
}

async function balance(call: Call, identity: RecordData, unit: 'COUNT' | 'POINT' = 'COUNT') {
  const r = await call('quota.query', identity);
  if (r.code !== '10000' || r.quota_unit !== unit || !count(r.total) || !count(r.used) || !count(r.remaining) ||
      r.remaining + r.used > r.total || !Number.isFinite(validTime(r.as_of_time))) throw businessFailure(r, 'balance_fields');
  // Reserved quota is neither available nor used.
  return { remaining: r.remaining, used: r.used, total: r.total, asOf: r.as_of_time };
}

function purchaseLinks(r: RecordData): Reply {
  if (r.code !== '10000') {
    switch (r.sub_code) {
      case 'NOW_PAY_PURCHASE_LINK_CREATING': return fail('creating', 202);
      case 'NOW_PAY_PURCHASE_LINK_INVALID': return fail('expired');
      case 'NOW_PAY_CHARGING_OPTION_UNAVAILABLE': return fail('sku_unavailable');
      case 'NOW_PAY_PRODUCT_NOT_PURCHASABLE': return fail('unavailable');
      case 'NOW_PAY_ORDER_CONFLICT': return fail('conflict');
      default: return unavailable();
    }
  }
  if (!str(r.purchase_url, 512) || !str(r.purchase_qr_code, 512) ||
      /[\s\\]/.test(r.purchase_url + r.purchase_qr_code)) return unavailable();
  const url = new URL(r.purchase_url);
  const qr = new URL(r.purchase_qr_code);
  if (url.username || url.password || url.port || qr.username || qr.password ||
      qr.origin !== 'https://mobilecodec.alipay.com' ||
      !((url.protocol === 'alipays:' && url.host === 'platformapi' && url.pathname === '/startapp') ||
        (url.protocol === 'https:' && (url.hostname === 'alipay.com' || url.hostname.endsWith('.alipay.com'))))) return unavailable();
  const expiresAt = validTime(r.expire_time);
  if (!Number.isFinite(expiresAt)) return unavailable();
  if (expiresAt <= Date.now()) return fail('expired');
  return ok({ purchaseUrl: r.purchase_url, qrCode: r.purchase_qr_code, expiresAt });
}

export type DebitResult =
  | { state: 'succeeded'; requestNo: string; consumed: number; remainingAtDebit?: number; updatedAt?: string }
  | { state: 'failed' | 'insufficient' | 'pending'; requestNo: string };

function resultOf(r: RecordData, requestNo: string, initial: boolean, unit: string, amount: number): DebitResult {
  if (r.code === '10000') {
    if (r.consume_status === 'FAILED') return { state: 'failed', requestNo };
    if (r.consume_status === 'SUCCEEDED' && r.quota_unit === unit && r.consumed === amount &&
        (r.remaining === undefined || count(r.remaining))) {
      return { state: 'succeeded', requestNo, consumed: amount, remainingAtDebit: r.remaining as number | undefined,
        updatedAt: str(r.update_time, 32) ? r.update_time : undefined };
    }
  } else if (initial && r.sub_code === 'NOW_PAY_QUOTA_INSUFFICIENT') return { state: 'insufficient', requestNo };
  return { state: 'pending', requestNo };
}

type Task = 'catalog' | 'quota' | 'purchase' | 'redeem' | 'refresh';
interface Stored {
  id: string; app: string; args: string; receipt: string | null; attempts: number; due: number; created: number;
}
const DELAYS = [12_000, 60_000, 300_000, 1_800_000] as const;
type Schedule = (due: number) => Promise<void>;

/** A durable, account-scoped journal. Serialize duplicates before any remote call, including during
 * an alarm. The persisted provider request number survives isolate restarts and client retries. */
export class CountLedger {
  private readonly db: Sql;
  private readonly cfg: PackConfig;
  private readonly call: Call;
  private readonly schedule: Schedule;
  private readonly active = new Map<string, { user: string; lookup: boolean; signature: string; work: Promise<Reply> }>();

  constructor(db: Sql, cfg: PackConfig, call: Call, schedule: Schedule) {
    this.db = db;
    this.cfg = cfg;
    this.call = call;
    this.schedule = schedule;
    db.exec('CREATE TABLE IF NOT EXISTS pack_ops (id TEXT PRIMARY KEY, app TEXT NOT NULL, args TEXT NOT NULL, receipt TEXT, attempts INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)');
    db.exec('CREATE INDEX IF NOT EXISTS pack_due ON pack_ops(due) WHERE due > 0');
  }

  private read(id: string): Stored | undefined {
    return this.db.exec('SELECT * FROM pack_ops WHERE id=?', id).toArray()[0] as unknown as Stored | undefined;
  }

  private match(row: Stored, user: string) {
    const args = JSON.parse(row.args) as RecordData;
    if (row.app !== this.cfg.ALIPAY_APP_ID || args.out_product_id !== this.cfg.outProductId ||
        args.external_buyer_id !== user) throw new Error('binding');
    return args;
  }

  async run(task: Task, user: string, input: RecordData = {}): Promise<Reply> {
    if (!USER.test(user)) return fail('user', 400);
    const identity = { out_product_id: this.cfg.outProductId, external_buyer_id: user };
    if (task === 'quota') {
      const q = await balance(this.call, identity, unitOf(this.cfg));
      // Only what Alipay has granted counts as a top-up: not a link, not a return to the page.
      return ok(this.cfg.unit ? { ...q, topUps: Math.floor(q.total / this.cfg.tiers[0]!.amount) } : q);
    }
    if (task === 'catalog') return ok(await catalogue(this.call, this.cfg));
    const buy = task === 'purchase';
    if ((this.cfg.mode !== 'live' && buy) || (this.cfg.mode === 'inspect' && task === 'redeem')) return fail('unavailable');
    if (!str(input.requestId, 96) || !(buy ? UUID : DELIVERY).test(input.requestId)) return fail('id', 400);
    const points = this.cfg.unit === 'POINT';
    if (points && buy && (!count(input.amount) || !str(input.price, 12))) return fail('fields', 400);
    if (points && task === 'redeem' && (!count(input.amount) || input.amount < 1 || input.amount > MOST_POINTS)) return fail('amount', 400);
    if (buy && !this.cfg.newYear && !points && !str(input.skuId, 32)) return fail('sku', 400);
    if (task === 'redeem' && (!str(input.reason, 256) || /[\u0000-\u001f]/.test(input.reason))) return fail('reason', 400);
    const id = (buy ? 'p:' : 'c:') + input.requestId;
    const signature = JSON.stringify([user, input.skuId, input.reason, input.amount, input.price]);
    const active = this.active.get(id);
    if (active) {
      if (active.user !== user) return fail('conflict');
      // A read can join an in-flight write. A write racing a read must still compare its immutable reason.
      if (task === 'refresh' || active.signature === signature) return active.work;
      if (task === 'redeem' && active.lookup) {
        const prior = this.read(id);
        const args = prior && this.match(prior, user);
        if (args && args.consume_reason === input.reason && args.amount === this.uses(input)) return active.work;
      }
      return fail('conflict');
    }
    const work = this.perform(task, id, identity, input);
    this.active.set(id, { user, lookup: task === 'refresh', signature, work });
    try { return await work; } finally { this.active.delete(id); }
  }

  /** What one answer takes. Only points have a cost of their own; a use is one use. */
  private uses(input: RecordData): number { return this.cfg.unit === 'POINT' ? input.amount as number : 1; }

  private async perform(task: Task, id: string, identity: RecordData, input: RecordData): Promise<Reply> {
    const old = this.read(id);
    const orig = old && this.match(old, String(identity.external_buyer_id));
    if (orig && ((task === 'purchase' && !this.cfg.newYear && this.cfg.unit !== 'POINT' && orig.sku_id !== input.skuId) ||
        (task === 'redeem' && (orig.consume_reason !== input.reason || orig.amount !== this.uses(input))))) return fail('conflict');
    if (task === 'purchase') {
      if (old?.receipt && JSON.parse(old.receipt).expiresAt <= Date.now()) return fail('expired');
      const catalog = await catalogue(this.call, this.cfg);
      if (!catalog.sale) return fail('unavailable');
      // Each pinned New Year product has exactly one verified option. Select it here,
      // inside the journal, without a second round trip. Never change a retry's SKU.
      // A top-up names its points and the price the person was shown: the option must have both.
      const points = this.cfg.unit === 'POINT';
      const skuId = this.cfg.newYear ? catalog.options[0]?.skuId
        : points ? catalog.options.find((o) => o.amount === input.amount && samePrice(o.price, String(input.price)))?.skuId : input.skuId;
      if (!skuId || (orig && orig.sku_id !== skuId) || !catalog.options.some((s) => s.skuId === skuId)) return fail('sku_unavailable');
      const args = orig ?? { ...identity, out_request_no: 'buy_' + crypto.randomUUID(), sku_id: skuId, callback_url: this.cfg.newYear ? 'https://zixi.impf.ai/?view=you&ny_pay=return' : points ? TAOCHRONOS : CALLBACK };
      if (!old) this.save(id, args, 0);
      // Keep purchase tokens out of storage. The same key always addresses the same provider intent.
      const result = purchaseLinks(await this.call('purchase.create', args));
      if (result.status === 200 || result.body.error === 'expired') {
        const expiresAt = result.status === 200 ? result.body.expiresAt : 0;
        this.db.exec('UPDATE pack_ops SET receipt=? WHERE id=?', JSON.stringify({ expiresAt }), id);
      }
      return result;
    }
    if (old?.receipt) return ok(JSON.parse(old.receipt));
    if (!old && task === 'refresh') return fail('not_found', 404);
    if (!old) {
      const q = await balance(this.call, identity, unitOf(this.cfg));
      if (q.remaining < this.uses(input)) return fail('insufficient', 402);
      this.save(id, { ...identity, out_request_no: 'use_' + crypto.randomUUID(), amount: this.uses(input), consume_reason: input.reason },
        Date.now() + DELAYS[0]);
      // A crash after upstream success must not strand a debit without a scheduled lookup.
      await this.arm();
    }
    const row = this.read(id)!;
    const args = this.match(row, String(identity.external_buyer_id));
    const requestNo = String(args.out_request_no);
    const pending = { state: 'pending', requestNo } as const;
    let result: DebitResult = pending;
    try {
      const data = old ? await this.call('quota.refresh', { ...identity, out_request_no: requestNo })
        : await this.call('quota.verify', args);
      result = resultOf(data, requestNo, !old, unitOf(this.cfg), Number(args.amount));
    } catch { /* unknown is not failed; never generate a second debit */ }
    if (result.state !== 'pending') {
      this.db.exec('UPDATE pack_ops SET receipt=?, due=0 WHERE id=?', JSON.stringify(result), id);
    } else if (old && row.due > 0 && Date.now() >= row.due) {
      const delay = DELAYS[row.attempts + 1];
      this.db.exec('UPDATE pack_ops SET attempts=attempts+1, due=? WHERE id=?', delay ? Date.now() + delay : 0, id);
    }
    return ok(result);
  }

  private save(id: string, args: RecordData, due: number) {
    this.db.exec('INSERT INTO pack_ops(id,app,args,due,created) VALUES(?,?,?,?,?)',
      id, this.cfg.ALIPAY_APP_ID, JSON.stringify(args), due, Date.now());
  }

  private async arm() {
    const due = this.db.exec('SELECT MIN(due) AS next FROM pack_ops WHERE due>0').toArray()[0]?.next;
    if (typeof due === 'number') await this.schedule(Math.max(due, Date.now() + 1000));
  }

  async reconcile() {
    const rows = this.db.exec('SELECT id,args FROM pack_ops WHERE due>0 AND due<=? ORDER BY due LIMIT 4', Date.now()).toArray();
    for (const row of rows) {
      const args = JSON.parse(String(row.args));
      try {
        await this.run('refresh', args.external_buyer_id, { requestId: String(row.id).slice(2) });
      } catch {
        // Configuration changes must not query a different merchant or silently discard the record.
        this.db.exec('UPDATE pack_ops SET due=0 WHERE id=?', row.id);
      }
    }
    await this.arm();
  }
}

type AlarmStorage = { sql: Sql; setAlarm(due: number): Promise<void> };

/** No public route into this object. Its namespace is selected from the verified login. */
export class ZixiPayments {
  private readonly ledger: CountLedger | null;
  private readonly points: CountLedger | null;
  /** The catalogue of points, kept half a minute while it is on sale. A top-up always asks Alipay afresh. */
  private offer?: { until: number; reply: Reply };
  private readonly env: PackEnv;
  private since = 0;
  private hits = 0;

  constructor(state: { storage: AlarmStorage }, env: PackEnv) {
    this.env = env;
    const cfg = packConfig(env);
    this.ledger = cfg ? new CountLedger(state.storage.sql, cfg,
      (action, biz) => callAlipay(cfg, action, biz), (due) => state.storage.setAlarm(due)) : null;
    // One journal settles in an object, never two: points wait until the packs of the old switch are closed.
    const points = cfg && cfg.mode !== 'inspect' ? null : pointsConfig(env);
    this.points = points ? new CountLedger(state.storage.sql, points,
      (action, biz) => reliableCall(callAlipay, points, action, biz), (due) => state.storage.setAlarm(due)) : null;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return json(disabled());
    // Only TaoChronos's relay names a unit (its service binding). No HTTP route of this Worker passes one on.
    const { task, user, input, unit } = (await request.json()) as { task: Task; user: string; input: RecordData; unit?: string };
    const points = unit === 'POINT';
    const ledger = points ? this.points : this.ledger;
    if (!ledger) return json(disabled());
    if (!points && this.env.ZIXI_PAY_MODE === 'inspect' && user !== this.env.ZIXI_PAY_TEST_USER) return json(disabled());
    if (!['purchase', 'catalog', 'quota', 'redeem', 'refresh'].includes(task)) return json(disabled());
    if (Date.now() - this.since >= 60_000) { this.since = Date.now(); this.hits = 0; }
    if (++this.hits > 36) return json(fail('rate_limited', 429));
    try {
      if (points && task === 'catalog' && this.offer && Date.now() < this.offer.until) return json(this.offer.reply);
      const reply = await ledger.run(task, user, input);
      if (points && task === 'catalog') this.offer = reply.body.sale === true ? { until: Date.now() + 30_000, reply } : undefined;
      if (!points && task === 'catalog' && reply.body.inspect === true && inspectionIds(this.env)) reply.body.inspectOthers = true;
      return json(reply);
    } catch (e) {
      if (!points && this.env.ZIXI_PAY_MODE === 'inspect' && user === this.env.ZIXI_PAY_TEST_USER &&
          (task === 'catalog' || task === 'quota')) {
        const stage = e instanceof GatewayError ? e.stage : 'ledger';
        return json({ status: 503, body: { error: 'pay_unconfirmed', inspection: stage } });
      }
      // Do not log signed payloads, links, secrets, account IDs or user-supplied data.
      return json(unavailable());
    }
  }

  async alarm(): Promise<void> {
    if (this.points) await this.points.reconcile();
    else if (this.env.ZIXI_PAY_MODE !== 'inspect') await this.ledger?.reconcile();
  }
}

async function send(env: PackEnv, user: string, task: Task, input: RecordData): Promise<Response> {
  const ns = env.PAYMENTS;
  if (!ns || !USER.test(user)) return json(disabled());
  const store = ns.get(ns.idFromName('pack:' + user));
  try {
    return await store.fetch(new Request('https://pack.internal/', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user, task, input }),
    }));
  } catch { return json(unavailable()); }
}

/** Candidate products are not linked to a wallet. Accept only a fixed server-side list.
 * No client input can select a product, a buyer, or a transaction for these checks. */
function inspectionIds(env: PackEnv): string[] | null {
  const ids = env.ZIXI_NY_INSPECT_PRODUCTS?.split(',').map(id => id.trim());
  if (!ids?.length || ids.length > 4 || new Set(ids).size !== ids.length ||
      ids.some(id => !/^DIRECT_[a-f0-9]{32}$/.test(id) || id === env.ZIXI_PAY_PRODUCT_ID)) return null;
  return ids;
}

async function inspectProducts(cfg: PackConfig, ids: string[], user: string) {
  const label = (s: unknown) => typeof s === 'string' && /^[A-Z_]{1,32}$/.test(s) ? s : '';
  const products = await Promise.all(ids.map(async (outProductId, i) => {
    const alias = 'ABCD'[i]!;
    try {
      const call: Call = (action, biz) => {
        if (action !== 'charge.query' && action !== 'quota.query') throw new Error('read only');
        return callAlipay(cfg, action, biz);
      };
      const c = await catalogue(call, { ...cfg, mode: 'inspect', outProductId, tiers: [] });
      const isCount = c.billingMode === 'QUANTITY' && c.quotaUnit === 'COUNT';
      let remaining: number | null = null;
      if (isCount && c.status === 'ENABLED') {
        const q = await balance(call, { out_product_id: outProductId, external_buyer_id: user }).catch(() => null);
        remaining = q?.remaining ?? null;
      }
      // Never return the management link, product ID, sku_id, buyer or the unfiltered payload.
      const name = /DIRECT_|https?:|usr_|[\u0000-\u001f]/i.test(c.productName) ? '' : c.productName;
      return { alias, name, status: label(c.status), mode: label(c.billingMode), unit: label(c.quotaUnit),
        options: c.options.map(({ amount, price }) => ({ amount, price })), remaining };
    } catch {
      return { alias, name: '', status: 'UNCONFIRMED', mode: '', unit: '', options: [], remaining: null };
    }
  }));
  return json(ok({ products }));
}

/** Called only after the Worker's same-origin, session and account checks. */
export async function publicPack(request: Request, env: PackEnv, who: Person, path: string): Promise<Response> {
  const cfg = packConfig(env);
  if (!cfg || (cfg.mode === 'inspect' && who.user !== env.ZIXI_PAY_TEST_USER)) return json(disabled());
  if (path === '/api/pay/inspect-products') {
    if (cfg.mode !== 'inspect' || !USER.test(who.user)) return json(disabled());
    const ids = inspectionIds(env);
    if (!ids) return json(disabled());
    if (request.method !== 'GET') return json(fail('method', 405));
    if (new URL(request.url).search) return json(fail('fields', 400));
    return inspectProducts(cfg, ids, who.user);
  }
  if (path === '/api/pay/catalog' || path === '/api/pay/quota') {
    if (request.method !== 'GET') return json(fail('method', 405));
    return send(env, who.user, path === '/api/pay/catalog' ? 'catalog' : 'quota', {});
  }
  if (path !== '/api/pay/purchase') return json(disabled());
  if (request.method !== 'POST') return json(fail('method', 405));
  if (cfg.mode !== 'live') return json(fail('unavailable'));
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json(fail('origin', 403));
  if (request.headers.get('Content-Type')?.split(';')[0]?.trim() !== 'application/json') return json(fail('type', 415));
  const reader = request.body?.getReader();
  if (!reader) return json(fail('body', 400));
  const buf = new Uint8Array(1024);
  let size = 0;
  let input: unknown;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (chunk.value.length + size > buf.length) { await reader.cancel(); return json(fail('too_large', 413)); }
      buf.set(chunk.value, size);
      size += chunk.value.length;
    }
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buf.subarray(0, size)));
  } catch { return json(fail('body', 400)); }
  if (!obj(input) || Object.keys(input).sort().join(',') !== 'requestId,skuId') return json(fail('fields', 400));
  return send(env, who.user, 'purchase', { requestId: input.requestId, skuId: input.skuId });
}

export type DeliveryDecision = DebitResult | { state: 'no_balance' | 'unavailable' | 'not_found' | 'conflict' };

/**
 * Server-side seam for a future approved entitlement. NO raw HTTP debit/refresh endpoints.
 * deliveryId identifies one immutable, durable job. Replaying it may return the SAME success:
 * the caller must release the saved output once, atomically keyed by (user, deliveryId).
 * Recover transport errors using the identical job ID. Never change it to clear uncertainty.
 */
export async function settlePack(
  env: PackEnv, who: Person, delivery: { deliveryId: string; reason: string } | { deliveryId: string; lookupOnly: true },
): Promise<DeliveryDecision> {
  const cfg = packConfig(env);
  if (!cfg || cfg.mode === 'inspect') return { state: 'unavailable' };
  const res = 'lookupOnly' in delivery
    ? await send(env, who.user, 'refresh', { requestId: delivery.deliveryId })
    : await send(env, who.user, 'redeem', { requestId: delivery.deliveryId, reason: delivery.reason });
  const body = (await res.json().catch(() => null)) as RecordData | null;
  if (res.status === 402 && body?.error === 'insufficient') return { state: 'no_balance' };
  if (body?.error === 'not_found' || body?.error === 'conflict') return { state: body.error };
  if (res.status !== 200 || !body || !str(body.requestNo, 128)) return { state: 'unavailable' };
  if ((body.state === 'succeeded' && body.consumed === 1) || body.state === 'pending' ||
      body.state === 'failed' || body.state === 'insufficient') return body as DebitResult;
  return { state: 'unavailable' };
}
